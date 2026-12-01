import { expect, layer } from "@effect/vitest";
import { Config, Effect, FileSystem, Option, Schedule } from "effect";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { Page } from "playwright";
import { Browser } from "../support/browser.ts";
import { TestLive, withCase } from "../support/case.ts";
import { startControlledSelfHost, startFreshSelfHost } from "../support/managed-server.ts";
import { serverControl } from "../support/server-control.ts";
import { Target } from "../support/platform.ts";
import { scenarios } from "../test-plan.ts";

const releasesPath = "/repos/ashutoshpw/executor/releases";
const password = "correct horse battery";

interface Asked {
  readonly method: string;
  readonly url: string;
  readonly headers: IncomingHttpHeaders;
}

type Release = {
  readonly tag_name: string;
  readonly draft: boolean;
  readonly prerelease: boolean;
};

type Answer = "releases" | "unavailable" | "malformed" | "hold";

const upstreamRegistry = Config.NonEmptyString("E2E_NPM_REGISTRY").pipe(Config.option);

const releaseApi = (options: {
  readonly releases: ReadonlyArray<Release>;
  readonly answer?: Answer;
}) =>
  Effect.gen(function* () {
    const upstream = yield* upstreamRegistry;
    return yield* Effect.acquireRelease(
      Effect.callback<{
        readonly origin: string;
        readonly asked: Array<Asked>;
        readonly npmReleaseChecks: Array<Asked>;
        answer: Answer;
        close: () => void;
      }>((resume) => {
        const asked: Array<Asked> = [];
        const npmReleaseChecks: Array<Asked> = [];
        const state = { answer: options.answer ?? "releases" };
        const server = createServer((request, response) => {
          if (request.url?.split("?")[0] === "/-/package/executor/dist-tags") {
            npmReleaseChecks.push({
              method: request.method ?? "",
              url: request.url,
              headers: request.headers,
            });
            response.writeHead(404);
            response.end();
            return;
          }
          if (request.url?.split("?")[0]?.endsWith("/releases")) {
            asked.push({
              method: request.method ?? "",
              url: request.url,
              headers: request.headers,
            });
            if (state.answer === "hold") return;
            if (state.answer === "unavailable") {
              response.writeHead(503);
              response.end();
              return;
            }
            response.writeHead(200, { "content-type": "application/json" });
            response.end(state.answer === "malformed" ? "{" : JSON.stringify(options.releases));
            return;
          }
          if (Option.isSome(upstream)) {
            void fetch(`${upstream.value.replace(/\/+$/u, "")}${request.url}`, {
              headers: { accept: request.headers.accept ?? "*/*" },
            })
              .then((answer) =>
                answer.arrayBuffer().then((bytes) => {
                  response.writeHead(answer.status, {
                    "content-type":
                      answer.headers.get("content-type") ?? "application/octet-stream",
                  });
                  response.end(Buffer.from(bytes));
                }),
              )
              .catch(() => {
                response.writeHead(502);
                response.end();
              });
            return;
          }
          response.writeHead(404);
          response.end();
        });
        server.listen(0, "127.0.0.1", () => {
          const address = server.address();
          const port = typeof address === "object" && address !== null ? address.port : 0;
          resume(
            Effect.succeed({
              origin: `http://127.0.0.1:${port}`,
              asked,
              npmReleaseChecks,
              get answer() {
                return state.answer;
              },
              set answer(next: Answer) {
                state.answer = next;
              },
              close: () => {
                server.closeAllConnections();
                server.close();
              },
            }),
          );
        });
      }),
      (stub) => Effect.sync(() => stub.close()),
    );
  });

const proxy = Effect.acquireRelease(
  Effect.callback<{ readonly origin: string; readonly seen: Array<string>; close: () => void }>(
    (resume) => {
      const seen: Array<string> = [];
      const server = createServer((request, response) => {
        seen.push(request.url ?? "");
        response.writeHead(502);
        response.end();
      });
      server.on("connect", (request, socket) => {
        seen.push(request.url ?? "");
        socket.end("HTTP/1.1 502 Bad Gateway\r\n\r\n");
      });
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        const port = typeof address === "object" && address !== null ? address.port : 0;
        resume(
          Effect.succeed({
            origin: `http://127.0.0.1:${port}`,
            seen,
            close: () => {
              server.closeAllConnections();
              server.close();
            },
          }),
        );
      });
    },
  ),
  (stub) => Effect.sync(() => stub.close()),
);

const closedPort = Effect.callback<number>((resume) => {
  const server = createServer();
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    const port = typeof address === "object" && address !== null ? address.port : 0;
    server.close(() => resume(Effect.succeed(port)));
  });
});

const send = (origin: string, method: "GET" | "POST", route: string, data?: unknown) =>
  Effect.gen(function* () {
    const browser = yield* Browser;
    return yield* browser.use(`${method} ${route}`, (page) =>
      page.request
        .fetch(`${origin}${route}`, {
          method,
          headers: { origin },
          ...(data === undefined ? {} : { data }),
        })
        .then((response) => response.text().then((body) => ({ status: response.status(), body }))),
    );
  });

const people = (origin: string) =>
  Effect.gen(function* () {
    const browser = yield* Browser;
    const owner = {
      name: "Alex Owner",
      email: "owner@example.test",
      password,
      organizationName: "Example Studio",
    };
    expect((yield* send(origin, "POST", "/api/auth/self-host/setup", owner)).status).toBe(200);
    const listed = yield* send(origin, "GET", "/api/auth/organization/list");
    const [organization] = JSON.parse(listed.body) as Array<{ id: string; slug: string }>;
    const invite = (role: "admin" | "member") =>
      send(origin, "POST", "/api/auth/organization/invite-member", {
        email: `${role}@example.test`,
        role,
        organizationId: organization!.id,
      }).pipe(Effect.map((response) => (JSON.parse(response.body) as { id: string }).id));
    const invitations = { admin: yield* invite("admin"), member: yield* invite("member") };
    const signOut = browser.use("Sign out", (page) => page.context().clearCookies());
    for (const role of ["admin", "member"] as const) {
      yield* signOut;
      expect(
        (yield* send(origin, "POST", "/api/auth/self-host/register", {
          invitation: invitations[role],
          email: `${role}@example.test`,
          name: `Sam ${role}`,
          password,
        })).status,
      ).toBe(200);
    }
    const signIn = (role: "owner" | "admin" | "member") =>
      Effect.gen(function* () {
        yield* signOut;
        expect(
          (yield* send(origin, "POST", "/api/auth/sign-in/email", {
            email: `${role}@example.test`,
            password,
          })).status,
        ).toBe(200);
      });
    return { slug: organization!.slug, signIn };
  });

const opener = (page: Page) =>
  page.locator("aside.sidebar").getByRole("button", { name: /^How to update to v/ });

const openApps = (origin: string, slug: string) =>
  Effect.gen(function* () {
    const browser = yield* Browser;
    yield* browser.use("Open the apps page", (page) =>
      page
        .setViewportSize({ width: 1280, height: 800 })
        .then(() => page.goto(`${origin}/org/${slug}/apps`))
        .then(() => page.getByRole("heading", { level: 1, name: /^Apps/ }).waitFor())
        .then(() => page.waitForLoadState("networkidle")),
    );
  });

const status = (origin: string, slug: string) =>
  send(origin, "GET", `/api/self-host/update?organization=${slug}`);

const askedOnce = (asked: ReadonlyArray<Asked>) =>
  Effect.suspend(() =>
    asked.length > 0 ? Effect.void : Effect.fail(new Error("GitHub Releases was not asked")),
  ).pipe(Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 100 }));

const beta: ReadonlyArray<Release> = [
  { tag_name: "executor@1.6.12", draft: false, prerelease: false },
  { tag_name: "executor@2.0.0-beta.142", draft: false, prerelease: true },
];
const release = { EXECUTOR_BUILD_VERSION: "2.0.0-beta.141" };
const loopback = { EXECUTOR_URL_ALLOW_LOOPBACK_HTTP: "true" };

layer(TestLive, { excludeTestServices: true })("Self-host update check", (it) => {
  it.effect(scenarios.selfHostUpdateCheck.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);

            yield* signIn("owner");
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            yield* openApps(origin, slug);
            yield* browser.use("Wait for the update block", (page) => opener(page).waitFor());
            yield* browser.checkpoint("Update available for the owner");
            expect(
              yield* browser.use("Read the block", (page) =>
                page
                  .locator("aside.sidebar .sidebar-update")
                  .innerText()
                  .then((text) => text.split("\n").filter((line) => line.trim() !== "")),
              ),
            ).toEqual(["Update available", "Version 2.0.0-beta.142 is available."]);
            yield* browser.use("Open how to update", (page) =>
              opener(page)
                .focus()
                .then(() => page.keyboard.press("Enter"))
                .then(() => page.getByRole("dialog", { name: "How to update" }).waitFor()),
            );
            yield* browser.checkpoint("How to update");
            expect(
              yield* browser.use("Read how to update", (page) =>
                page.getByRole("dialog", { name: "How to update" }).evaluate((dialog) => ({
                  description: dialog.querySelector("p")?.textContent,
                  steps: [...dialog.querySelectorAll("ol > li")].map((step) =>
                    (step as HTMLElement).innerText.replace(/\s+/gu, " ").trim(),
                  ),
                  notes: dialog.querySelector("a")?.getAttribute("href"),
                })),
              ),
            ).toEqual({
              description:
                "This instance runs v2.0.0-beta.141; v2.0.0-beta.142 is available. Only owners and admins see this.",
              steps: [
                "Stop the container and back up its data volume.",
                "No container image is configured. Build v2.0.0-beta.142 from the source repository, or set EXECUTOR_CONTAINER_IMAGE to an image you publish.",
                "Remove only the stopped container, then run it again with the same volume and settings.",
              ],
              notes:
                "https://github.com/ashutoshpw/executor/releases/tag/executor%402.0.0-beta.142",
            });
            yield* browser.use("Close how to update", (page) =>
              page.keyboard
                .press("Escape")
                .then(() =>
                  page
                    .getByRole("dialog", { name: "How to update" })
                    .waitFor({ state: "detached" }),
                ),
            );
            expect(
              yield* browser.use("Read the focused control", (page) =>
                page.evaluate(() => document.activeElement?.getAttribute("aria-label") ?? null),
              ),
            ).toBe("How to update to v2.0.0-beta.142");

            yield* signIn("admin");
            yield* openApps(origin, slug);
            yield* browser.use("Wait for the admin's update block", (page) =>
              opener(page).waitFor(),
            );

            yield* signIn("member");
            yield* openApps(origin, slug);
            expect(
              yield* browser.use("Check the member sees nothing", (page) =>
                Promise.all([
                  opener(page).count(),
                  page.locator("aside.sidebar .sidebar-notice").count(),
                ]),
              ),
            ).toEqual([0, 0]);
            expect((yield* status(origin, slug)).status).toBe(403);
            yield* browser.use("Sign out the member", (page) => page.context().clearCookies());
            expect((yield* status(origin, slug)).status).toBe(401);

            expect(stub.asked).toHaveLength(1);
            const [question] = stub.asked;
            expect([question!.method, question!.url]).toEqual([
              "GET",
              `${releasesPath}?per_page=100`,
            ]);
            const sent = JSON.stringify(question!.headers);
            expect(Object.keys(question!.headers)).toContain("host");
            expect(Object.keys(question!.headers)).not.toContain("authorization");
            expect(question!.headers.host).toBe(new URL(stub.origin).host);
            for (const revealing of ["2.0.0-beta.141", slug, new URL(origin).host, "example"])
              expect(sent, revealing).not.toContain(revealing);
            expect(stub.npmReleaseChecks).toEqual([]);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckConfiguredRelease.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        const repository = "example-org/executor";
        const image = "ghcr.io/example-org/executor-selfhost";
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_RELEASE_REPOSITORY: repository,
              EXECUTOR_CONTAINER_IMAGE: image,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository,
                image,
              },
            });
            yield* openApps(origin, slug);
            yield* browser.use("Open the update instructions", (page) =>
              opener(page)
                .click()
                .then(() => page.getByRole("dialog", { name: "How to update" }).waitFor()),
            );
            expect(
              yield* browser.use("Read the configured fork release details", (page) =>
                page.getByRole("dialog", { name: "How to update" }).evaluate((dialog) => ({
                  pull: [...dialog.querySelectorAll("pre")].map((element) => element.textContent),
                  notes: dialog.querySelector("a")?.getAttribute("href"),
                })),
              ),
            ).toEqual({
              pull: [`docker pull ${image}:2.0.0-beta.142`],
              notes: `https://github.com/${repository}/releases/tag/executor%402.0.0-beta.142`,
            });
            expect(stub.asked.map((question) => question.url)).toEqual([
              `/repos/${repository}/releases?per_page=100`,
            ]);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckChannels.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({
              releases: [
                { tag_name: "executor@2.2.0-beta.2", draft: false, prerelease: true },
                { tag_name: "executor@2.2.0-beta.1", draft: false, prerelease: true },
              ],
            });
            const origin = yield* startFreshSelfHost(target, {
              ...loopback,
              EXECUTOR_BUILD_VERSION: "2.1.0",
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            yield* openApps(origin, slug);
            expect(yield* browser.use("Check stable", (page) => opener(page).count())).toBe(0);
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({ update: null });
          }),
        );

        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({
              releases: [
                { tag_name: "executor@2.1.0", draft: false, prerelease: false },
                { tag_name: "executor@2.0.0-beta.142", draft: false, prerelease: true },
              ],
            });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.1.0",
                repository: "ashutoshpw/executor",
              },
            });
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckDaily.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta, answer: "unavailable" });
            const instance = yield* startControlledSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            const origin = instance.metadata.origin;
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            const day = { milliseconds: 25 * 60 * 60 * 1000 };
            const restart = (moveClock: boolean) =>
              Effect.gen(function* () {
                yield* serverControl("stop");
                if (moveClock) yield* serverControl("clock/advance", 200, day);
                yield* serverControl("start");
                yield* signIn("owner");
                yield* openApps(origin, slug);
                return JSON.parse((yield* status(origin, slug)).body) as unknown;
              }).pipe(Effect.provideService(Target, instance));
            const asks = (count: number) =>
              Effect.suspend(() =>
                stub.asked.length >= count
                  ? Effect.void
                  : Effect.fail(new Error(`GitHub Releases was asked ${stub.asked.length} times`)),
              ).pipe(Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 100 }));

            expect(yield* restart(false)).toEqual({ update: null });
            expect(stub.asked).toHaveLength(1);
            stub.answer = "malformed";
            expect(yield* restart(true)).toEqual({ update: null });
            yield* asks(2);
            expect(yield* restart(false)).toEqual({ update: null });
            expect(stub.asked).toHaveLength(2);
            stub.answer = "releases";
            yield* restart(true);
            yield* asks(3);
            yield* browser.use("Wait for the update after a day", (page) =>
              page.reload().then(() => opener(page).waitFor()),
            );
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            expect(stub.asked).toHaveLength(3);
            stub.answer = "unavailable";
            yield* restart(true);
            yield* asks(4);
            expect(yield* restart(false)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            yield* browser.use("Wait for the update through the outage", (page) =>
              opener(page).waitFor(),
            );
            expect(stub.asked).toHaveLength(4);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckRecord.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const instance = yield* startControlledSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            const origin = instance.metadata.origin;
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            const restart = (moveClock: boolean) =>
              Effect.gen(function* () {
                yield* serverControl("stop");
                if (moveClock)
                  yield* serverControl("clock/advance", 200, { milliseconds: 25 * 60 * 60 * 1000 });
                yield* serverControl("start");
                yield* signIn("owner");
                yield* openApps(origin, slug);
                return JSON.parse((yield* status(origin, slug)).body) as unknown;
              }).pipe(Effect.provideService(Target, instance));
            yield* serverControl("stop").pipe(Effect.provideService(Target, instance));
            const record = `${instance.directory}/data/update-check.json`;
            const fs = yield* FileSystem.FileSystem;
            yield* fs.remove(record);
            yield* fs.makeDirectory(record);
            const warnings = fs
              .readFileString(`${instance.directory}/server.log`)
              .pipe(
                Effect.map((text) =>
                  text.split("\n").filter((line) => line.includes("Self-host update check")),
                ),
              );
            const warned = (count: number) =>
              warnings.pipe(
                Effect.filterOrFail(
                  (lines) => lines.length >= count,
                  () => new Error(`The server did not say ${count} times that the check is off`),
                ),
                Effect.retry({ schedule: Schedule.spaced("200 millis"), times: 100 }),
              );
            yield* serverControl("start").pipe(Effect.provideService(Target, instance));
            yield* warned(1);
            expect(yield* restart(true)).toEqual({ update: null });
            yield* warned(2);
            expect(yield* restart(false)).toEqual({ update: null });
            yield* warned(3);
            expect(stub.asked).toHaveLength(1);
            const lines = yield* warnings;
            expect(lines).toHaveLength(3);
            for (const line of lines) {
              expect(JSON.parse(line)).toMatchObject({ level: "WARN" });
              expect(line).toContain(
                `Self-host update check is off: it cannot write its record to ${record} (`,
              );
            }
            yield* fs.remove(record, { recursive: true });
            expect(yield* restart(false)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            expect(stub.asked).toHaveLength(2);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckMirror.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            expect(stub.asked).toHaveLength(1);
          }),
        );

        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const through = yield* proxy;
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
              HTTP_PROXY: through.origin,
              HTTPS_PROXY: through.origin,
              http_proxy: through.origin,
              https_proxy: through.origin,
              NO_PROXY: "",
              no_proxy: "",
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({
              update: {
                current: "2.0.0-beta.141",
                available: "2.0.0-beta.142",
                repository: "ashutoshpw/executor",
              },
            });
            expect(stub.asked).toHaveLength(1);
            expect(through.seen.filter((url) => url.includes("/releases"))).toEqual([]);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckOff.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
              EXECUTOR_NO_UPDATE_CHECK: "1",
            });
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            yield* openApps(origin, slug);
            expect(yield* browser.use("Check off", (page) => opener(page).count())).toBe(0);
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({ update: null });
            expect(stub.asked).toHaveLength(0);
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckAirGapped.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;

        yield* Effect.scoped(
          Effect.gen(function* () {
            const port = yield* closedPort;
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: `http://127.0.0.1:${port}`,
              EXECUTOR_NPM_REGISTRY: `http://127.0.0.1:${port}`,
            });
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            yield* openApps(origin, slug);
            expect(yield* browser.use("Check air-gapped", (page) => opener(page).count())).toBe(0);
            expect(
              yield* browser.use("Check no error is shown", (page) =>
                page.getByRole("alert").count(),
              ),
            ).toBe(0);
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({ update: null });
          }),
        );
      }),
    ),
  );

  it.effect(scenarios.selfHostUpdateCheckUnanswered.title, (context) =>
    withCase(
      context,
      Effect.gen(function* () {
        const browser = yield* Browser;
        const target = yield* Target;
        yield* Effect.scoped(
          Effect.gen(function* () {
            const stub = yield* releaseApi({ releases: beta, answer: "hold" });
            const origin = yield* startFreshSelfHost(target, {
              ...release,
              ...loopback,
              EXECUTOR_RELEASE_API_URL: stub.origin,
              EXECUTOR_NPM_REGISTRY: stub.origin,
            });
            yield* askedOnce(stub.asked);
            const { slug, signIn } = yield* people(origin);
            yield* signIn("owner");
            yield* openApps(origin, slug);
            expect(yield* browser.use("Check unanswered", (page) => opener(page).count())).toBe(0);
            expect(JSON.parse((yield* status(origin, slug)).body)).toEqual({ update: null });
            expect(stub.asked).toHaveLength(1);
          }),
        );
      }),
    ),
  );
});
