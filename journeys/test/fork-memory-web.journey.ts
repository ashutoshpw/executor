import { readFile } from "node:fs/promises";
import { expect } from "@effect/vitest";
import type { Page } from "@executor-js/lab";
import { Effect } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { journey, type HostedVisitor } from "../src/implementation/harness.ts";
import {
  agentsPage,
  checksPage,
  groupsPage,
  managePage,
  organizationPage,
} from "../src/journeys/fork-memory-web.ts";
import { openSignedIn } from "./support/hosted.ts";
import { cookieHeader } from "./support/fork-insights.ts";
import { personToken } from "./support/people.ts";

const pathIn = (person: HostedVisitor, rest: string) =>
  `/org/${person.organization?.slug ?? ""}${rest}`;

const fillMemory = async (page: Page, open: string, content: string, confirm: string) => {
  await page.getByRole("button", { name: open, exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: "What to remember" }).fill(content);
  await dialog.getByRole("button", { name: confirm, exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await page.getByRole("listitem").filter({ hasText: content }).waitFor();
};

for (const declaration of [managePage.selfHost, managePage.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      yield* openSignedIn(web, hosted, pathIn(hosted, "/memory"));
      yield* web.act("see the Personal tab", (page) =>
        page.getByRole("heading", { name: "No personal memories yet" }).waitFor(),
      );
      yield* web.checkpoint("empty");
      yield* web.act("add two memories", async (page) => {
        await fillMemory(page, "Add memory", "Prefers green tea in the morning", "Save");
        await fillMemory(page, "Add memory", "The standup is at 9:30", "Save");
      });
      yield* web.act("search for tea", async (page) => {
        await page.getByRole("searchbox", { name: "Search memories" }).fill("tea");
        await page.getByRole("main").getByRole("button", { name: "Search", exact: true }).click();
        await page
          .getByRole("listitem")
          .filter({ hasText: "standup" })
          .waitFor({ state: "detached" });
        await page.getByRole("listitem").filter({ hasText: "green tea" }).waitFor();
      });
      const found = yield* web.checkpoint("found");
      expect(found).toContain("Prefers green tea in the morning");
      expect(found).not.toContain("standup");

      yield* web.act("correct it and open its versions", async (page) => {
        await fillMemory(
          page,
          "Edit Prefers green tea in the morning",
          "Prefers black tea in the morning",
          "Save",
        );
        await page
          .getByRole("button", { name: "Versions of Prefers black tea in the morning" })
          .click();
        await page.getByRole("dialog").getByText("Prefers green tea in the morning").waitFor();
      });
      const versions = yield* web.checkpoint("versions");
      expect(versions.indexOf("black tea")).toBeLessThan(versions.indexOf("green tea"));

      let file = "";
      yield* web.act("close the versions, clear the search and export", async (page) => {
        await page.getByRole("dialog").getByRole("button", { name: "Close" }).first().click();
        await page.getByRole("searchbox", { name: "Search memories" }).fill("");
        await page.getByRole("listitem").filter({ hasText: "standup" }).waitFor();
        const downloading = page.waitForEvent("download");
        await page.getByRole("button", { name: "Export" }).click();
        const download = await downloading;
        expect(download.suggestedFilename()).toBe("executor-personal-memories.json");
        file = await readFile(await download.path(), "utf8");
      });
      expect(file).toContain("Prefers black tea in the morning");
      expect(file).toContain("The standup is at 9:30");
      yield* web.checkpoint("exported");

      yield* web.act("delete the tea memory", async (page) => {
        await page.getByRole("button", { name: "Delete Prefers black tea in the morning" }).click();
        await page.getByRole("dialog").getByRole("button", { name: "Delete memory" }).click();
        await page.getByRole("dialog").waitFor({ state: "detached" });
        await page.getByRole("listitem").filter({ hasText: "standup" }).waitFor();
      });
      const deleted = yield* web.checkpoint("deleted");
      expect(deleted).not.toContain("tea in the morning");
      expect(deleted).toContain("The standup is at 9:30");
    }),
  );

const remember = (person: HostedVisitor, memory: Record<string, string>) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const saved = yield* client.execute(
      HttpClientRequest.post(
        `${person.url}/api/organizations/${person.organization?.id ?? ""}/memories`,
      ).pipe(
        HttpClientRequest.setHeaders({ authorization: `Bearer ${personToken(person)}` }),
        HttpClientRequest.bodyJsonUnsafe(memory),
      ),
    );
    expect(saved.status).toBe(200);
  }).pipe(Effect.orDie);

for (const declaration of [groupsPage.selfHost, groupsPage.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      for (const memory of [
        { type: "preference", content: "Prefers short answers" },
        { topic: "profile", content: "Leads the design team" },
        { topic: "deploys", content: "Deploys stop on Fridays" },
        { topic: "deploys", type: "preference", content: "Prefers to deploy before noon" },
        { content: "The office has a piano" },
      ])
        yield* remember(hosted, { scope: "personal", ...memory });
      yield* openSignedIn(web, hosted, pathIn(hosted, "/memory"));
      yield* web.act("see the groups", async (page) => {
        for (const name of ["Preferences", "Profile", "Topics", "Other"])
          await page.getByRole("list", { name, exact: true }).waitFor();
      });
      const grouped = yield* web.checkpoint("grouped");
      expect(grouped).toContain("Deploys (2)");
      expect(grouped).not.toContain("Prefers to deploy before noon");
      yield* web.act("open the Deploys topic", async (page) => {
        await page.getByRole("button", { name: "Deploys (2)" }).click();
        await page.getByRole("listitem").filter({ hasText: "before noon" }).waitFor();
      });
      const opened = yield* web.checkpoint("opened");
      expect(opened).toContain("Deploys stop on Fridays");
      expect(opened).not.toContain("The office has a piano");
      expect(opened).not.toContain("Prefers short answers");
    }),
  );

const asOwner = (person: HostedVisitor, method: "POST" | "PUT", rest: string, body: unknown) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const answer = yield* client.execute(
      HttpClientRequest.make(method)(
        `${person.url}/api/organizations/${person.organization?.id ?? ""}/memories${rest}`,
      ).pipe(
        HttpClientRequest.setHeaders({
          cookie: cookieHeader(person),
          origin: new URL(person.url).origin,
        }),
        HttpClientRequest.bodyJsonUnsafe(body),
      ),
    );
    expect(answer.status).toBe(200);
  }).pipe(Effect.orDie);

for (const declaration of [checksPage.selfHost, checksPage.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      const office = "The office is on the third floor";
      for (const memory of [
        { content: "Standup is at 9:30", reviewOn: "2020-03-01" },
        { content: "The printer is broken", reviewOn: "2020-02-01" },
        { content: office, reviewOn: "2020-01-01" },
        { content: "The lease ends in the spring", reviewOn: "2999-01-01" },
      ])
        yield* remember(hosted, { scope: "personal", ...memory });
      yield* openSignedIn(web, hosted, pathIn(hosted, "/memory"));
      yield* web.act("open what needs checking", async (page) => {
        await page.getByRole("button", { name: "Needs checking (3)" }).click();
        await page.getByRole("list", { name: "Needs checking" }).waitFor();
      });
      const due = yield* web.checkpoint("due");
      expect(due).not.toContain("The lease ends in the spring");
      expect(due.indexOf(office)).toBeLessThan(due.indexOf("The printer is broken"));
      expect(due.indexOf("The printer is broken")).toBeLessThan(due.indexOf("Standup is at 9:30"));

      yield* web.act("confirm one, delete one and correct one", async (page) => {
        const gone = (content: string) =>
          page.getByRole("listitem").filter({ hasText: content }).waitFor({ state: "detached" });
        const dialog = page.getByRole("dialog");
        await page.getByRole("button", { name: `Still correct: ${office}` }).click();
        await dialog.getByLabel("Check again on (optional)").fill("2999-06-01");
        await dialog.getByRole("button", { name: "Still correct" }).click();
        await gone(office);
        await page.getByRole("button", { name: "Delete The printer is broken" }).click();
        await dialog.getByRole("button", { name: "Delete memory" }).click();
        await gone("The printer is broken");
        await page.getByRole("button", { name: "Edit Standup is at 9:30" }).click();
        await dialog.getByRole("textbox", { name: "What to remember" }).fill("Standup is at 10:00");
        await dialog.getByLabel("Check again on (optional)").fill("");
        await dialog.getByRole("button", { name: "Save", exact: true }).click();
        await page.getByRole("heading", { name: "Nothing needs checking" }).waitFor();
        await page.getByRole("button", { name: "Show all memories" }).first().click();
        await page.getByRole("list", { name: "Other" }).waitFor();
      });
      const checked = yield* web.checkpoint("checked");
      expect(checked).toContain("Check again on 2999-06-01");
      expect(checked).toContain("Standup is at 10:00");
      expect(checked).not.toContain("The printer is broken");
      expect(checked).not.toContain("Needs checking");

      const member = yield* hosted.invitee(yield* hosted.invite("member"), { join: true });
      yield* asOwner(hosted, "PUT", "/settings", { organizationMemory: true });
      yield* asOwner(hosted, "POST", "", {
        scope: "organization",
        content: "Releases go out on Tuesdays",
        reviewOn: "2020-01-01",
      });
      yield* openSignedIn(web, member, pathIn(member, "/memory?tab=organization"));
      yield* web.act("open what needs checking", async (page) => {
        await page.getByRole("button", { name: "Needs checking (1)" }).click();
        await page.getByRole("list", { name: "Needs checking" }).waitFor();
      });
      const seen = yield* web.checkpoint("member");
      expect(seen).toContain("Needs checking since 2020-01-01");
      expect(seen).not.toMatch(/button "(?:Edit|Delete|Still correct)/u);
    }),
  );

const note = (person: HostedVisitor, agent: string, content: string) =>
  remember(person, { scope: "agent", agent, content });

for (const declaration of [agentsPage.selfHost, agentsPage.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      yield* note(hosted, "Claude Code", "Run the type checker before the tests");
      yield* note(hosted, "Cursor", "Open the preview after a style change");
      yield* openSignedIn(web, hosted, pathIn(hosted, "/memory"));
      yield* web.act("open the Agents tab", async (page) => {
        await page.getByRole("tab", { name: "Agents" }).click();
        await page.getByRole("listitem").filter({ hasText: "type checker" }).waitFor();
      });
      const listed = yield* web.checkpoint("listed");
      expect(listed).toContain("For claude-code");
      expect(listed).toContain("For cursor");
      yield* web.act("choose claude-code", async (page) => {
        await page.getByRole("combobox", { name: "Filter by agent" }).click();
        await page.getByRole("option", { name: "claude-code" }).click();
        await page
          .getByRole("listitem")
          .filter({ hasText: "preview" })
          .waitFor({ state: "detached" });
        await page.getByRole("listitem").filter({ hasText: "type checker" }).waitFor();
      });
      const filtered = yield* web.checkpoint("filtered");
      expect(filtered).toContain("Run the type checker before the tests");
      expect(filtered).not.toContain("Open the preview after a style change");
    }),
  );

const suggestion = "Releases go out on Tuesdays";

for (const declaration of [organizationPage.selfHost, organizationPage.cloud])
  journey(declaration, ({ web, hosted }) =>
    Effect.gen(function* () {
      const member = yield* hosted.invitee(yield* hosted.invite("member"), { join: true });
      const organizationTab = "/memory?tab=organization";
      yield* openSignedIn(web, member, pathIn(member, organizationTab));
      yield* web.act("see that it is off", (page) =>
        page.getByRole("heading", { name: "Organization memory is off" }).waitFor(),
      );
      const off = yield* web.checkpoint("off");
      expect(off).toContain("An owner or admin can turn it on in Settings.");
      expect(off).not.toMatch(/button "(?:Add|Suggest)/u);

      yield* openSignedIn(web, hosted, pathIn(hosted, "/settings?tab=memory"));
      yield* web.act("turn it on and save", async (page) => {
        await page.getByRole("checkbox", { name: "Organization memory" }).click();
        await page.getByRole("button", { name: "Save" }).click();
        await page.getByText("Saved", { exact: true }).waitFor();
      });
      const on = yield* web.checkpoint("turned-on");
      expect(on).toContain('checkbox "Organization memory" [checked]');

      yield* openSignedIn(web, member, pathIn(member, organizationTab));
      yield* web.act("suggest a memory", (page) =>
        fillMemory(page, "Suggest a memory", suggestion, "Suggest"),
      );
      const suggested = yield* web.checkpoint("suggested");
      expect(suggested).toContain('list "Your suggestions"');

      yield* openSignedIn(web, hosted, pathIn(hosted, organizationTab));
      yield* web.act("see the suggestion", (page) =>
        page.getByRole("button", { name: `Approve ${suggestion}` }).waitFor(),
      );
      const waiting = yield* web.checkpoint("waiting");
      expect(waiting).toContain('list "Waiting for approval"');
      yield* web.act("approve it", async (page) => {
        await page.getByRole("button", { name: `Approve ${suggestion}` }).click();
        await page.getByRole("list", { name: "Other" }).waitFor();
      });

      yield* openSignedIn(web, member, pathIn(member, organizationTab));
      yield* web.act("see it shared", (page) =>
        page.getByRole("list", { name: "Other" }).waitFor(),
      );
      const shared = yield* web.checkpoint("shared");
      expect(shared).toContain(suggestion);
      expect(shared).not.toMatch(/button "(?:Edit|Delete|Approve|Reject)/u);
    }),
  );
