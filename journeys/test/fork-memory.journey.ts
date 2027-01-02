import { expect } from "@effect/vitest";
import type { ApiDriver, ApiMethod, ApiRequestOptions, ApiShaping } from "@executor-js/lab";
import { Effect, Redacted, Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { journey, type HostedPerson, type HostedVisitor } from "../src/implementation/harness.ts";
import {
  agent,
  organization,
  otherAgents,
  otherPeople,
  personal,
  secondOrganization,
  secrets,
} from "../src/journeys/fork-memory.ts";
import { answers, decoded } from "./support/api-apps.ts";
import { createOrganization } from "./support/people.ts";
import { cookieHeader, TaskDetail, TaskList } from "./support/fork-insights.ts";

const Memory = Schema.Struct({
  id: Schema.String,
  scope: Schema.String,
  agent: Schema.NullOr(Schema.String),
  status: Schema.String,
  type: Schema.String,
  content: Schema.String,
  thisOrganizationOnly: Schema.Boolean,
  source: Schema.String,
  version: Schema.Number,
});
const Memories = Schema.Struct({ memories: Schema.Array(Memory) });
const Versions = Schema.Struct({
  versions: Schema.Array(Schema.Struct({ version: Schema.Number, content: Schema.String })),
});
const Settings = Schema.Struct({ organizationMemory: Schema.Boolean });
const Tagged = Schema.Struct({ _tag: Schema.String });

const shaping: ApiShaping = {
  unsettled: [
    { field: "createdAt", because: "when a memory was saved differs every run" },
    { field: "updatedAt", because: "when a memory last changed differs every run" },
  ],
  opaqueIds: [{ field: "id", because: "memories, people and organizations get random IDs" }],
};

type Ask = (
  method: ApiMethod,
  path: string,
  options?: ApiRequestOptions,
) => ReturnType<ApiDriver["request"]>;

const withToken =
  (api: ApiDriver): Ask =>
  (method, path, options) =>
    api.request(method, path, { ...shaping, ...options });

const inDashboard =
  (api: ApiDriver, visitor: HostedVisitor, who: string): Ask =>
  (method, path, options) => {
    const cookie = cookieHeader(visitor);
    return api.request(method, path, {
      ...shaping,
      ...options,
      credential: "none",
      headers: { cookie, origin: new URL(api.url).origin },
      hides: [{ label: `${who}'s session cookie`, value: Redacted.make(cookie) }],
    });
  };

const memoriesIn = (base: string) => `${base}/memories`;

const save = (ask: Ask, base: string, body: Record<string, unknown>) =>
  Effect.gen(function* () {
    const saved = yield* ask("POST", memoriesIn(base), { body });
    yield* answers(saved, 200);
    return yield* decoded(saved, Memory);
  });
const found = (ask: Ask, base: string, query = "") =>
  Effect.gen(function* () {
    const listed = yield* ask("GET", `${memoriesIn(base)}${query}`);
    yield* answers(listed, 200);
    return (yield* decoded(listed, Memories)).memories.map((memory) => memory.content);
  });
const refused = (asked: ReturnType<Ask>, status: number, tag: string) =>
  Effect.gen(function* () {
    const answer = yield* asked;
    yield* answers(answer, status);
    expect((yield* decoded(answer, Tagged))._tag).toBe(tag);
  });
const joined = (hosted: HostedPerson) =>
  Effect.gen(function* () {
    return yield* hosted.invitee(yield* hosted.invite("member"), { join: true });
  });

for (const declaration of [personal.selfHost, personal.cloud])
  journey(declaration, ({ api }) =>
    Effect.gen(function* () {
      const ask = withToken(api);
      const tea = yield* save(ask, api.base, {
        scope: "personal",
        type: "preference",
        content: "Prefers green tea in the morning",
      });
      expect(tea).toMatchObject({
        scope: "personal",
        type: "preference",
        status: "active",
        source: "agent",
        thisOrganizationOnly: false,
        version: 1,
      });
      yield* save(ask, api.base, { scope: "personal", content: "The morning standup is at 9:30" });
      expect(yield* found(ask, api.base, "?search=tea%20morning")).toEqual([
        "Prefers green tea in the morning",
        "The morning standup is at 9:30",
      ]);
      expect(yield* found(ask, api.base, "?search=STANDUP")).toEqual([
        "The morning standup is at 9:30",
      ]);
      expect(yield* found(ask, api.base, "?search=100%25")).toEqual([]);

      const path = `${memoriesIn(api.base)}/${tea.id}`;
      const corrected = yield* ask("PATCH", path, {
        body: { version: 1, content: "Prefers black tea in the morning" },
      });
      yield* answers(corrected, 200);
      expect(yield* decoded(corrected, Memory)).toMatchObject({
        version: 2,
        type: "preference",
        content: "Prefers black tea in the morning",
      });
      yield* refused(
        ask("PATCH", path, { body: { version: 1, content: "Prefers coffee" } }),
        409,
        "MemoryChanged",
      );
      const history = yield* ask("GET", `${path}/versions`);
      yield* answers(history, 200);
      expect((yield* decoded(history, Versions)).versions).toEqual([
        { version: 2, content: "Prefers black tea in the morning" },
        { version: 1, content: "Prefers green tea in the morning" },
      ]);

      yield* answers(yield* ask("DELETE", path), 200);
      yield* refused(ask("GET", `${path}/versions`), 404, "MemoryNotFound");
      expect(yield* found(ask, api.base)).toEqual(["The morning standup is at 9:30"]);
      const exported = yield* ask("GET", `${memoriesIn(api.base)}/export`);
      yield* answers(exported, 200);
      expect((yield* decoded(exported, Memories)).memories.map((memory) => memory.content)).toEqual(
        ["The morning standup is at 9:30"],
      );
    }),
  );

for (const declaration of [otherPeople.selfHost, otherPeople.cloud])
  journey(declaration, ({ api, hosted }) =>
    Effect.gen(function* () {
      const owner = inDashboard(api, hosted, "the owner");
      const ownersAgent = withToken(api);
      const member = inDashboard(api, yield* joined(hosted), "the member");
      const people = [
        { mine: owner, others: [member], text: "The owner is planning a surprise party" },
        {
          mine: member,
          others: [owner, ownersAgent],
          text: "The member is looking for a new flat",
        },
      ];
      for (const { mine, others, text } of people) {
        const memory = yield* save(mine, api.base, { scope: "personal", content: text });
        const path = `${memoriesIn(api.base)}/${memory.id}`;
        for (const other of others) {
          expect(yield* found(other, api.base)).not.toContain(text);
          expect(yield* found(other, api.base, "/export")).not.toContain(text);
          yield* refused(other("GET", `${path}/versions`), 404, "MemoryNotFound");
          yield* refused(
            other("PATCH", path, { body: { version: 1, content: "Changed by someone else" } }),
            404,
            "MemoryNotFound",
          );
          yield* refused(other("DELETE", path), 404, "MemoryNotFound");
        }
        expect(yield* found(mine, api.base)).toContain(text);
      }
    }),
  );

for (const declaration of [otherAgents.selfHost, otherAgents.cloud])
  journey(declaration, ({ api, hosted }) =>
    Effect.gen(function* () {
      const ask = withToken(api);
      yield* refused(
        ask("POST", memoriesIn(api.base), { body: { scope: "agent", content: "No name" } }),
        400,
        "MemoryAgentRequired",
      );
      const note = yield* save(ask, api.base, {
        scope: "agent",
        agent: "Claude Code",
        content: "Run the type checker before the tests",
      });
      expect(note.agent).toBe("claude-code");
      const text = [note.content];
      expect(yield* found(ask, api.base, "?agent=claude-code")).toEqual(text);
      expect(yield* found(ask, api.base, "?agent=cursor")).toEqual([]);
      expect(yield* found(ask, api.base)).toEqual([]);
      const path = `${memoriesIn(api.base)}/${note.id}`;
      yield* refused(
        ask("PATCH", path, { body: { version: 1, agent: "cursor", content: "Skip the tests" } }),
        404,
        "MemoryNotFound",
      );
      yield* refused(ask("DELETE", `${path}?agent=cursor`), 404, "MemoryNotFound");
      expect(yield* found(inDashboard(api, hosted, "the person"), api.base)).toEqual(text);
    }),
  );

for (const declaration of [secondOrganization.selfHost, secondOrganization.cloud])
  journey(declaration, ({ api, hosted }) =>
    Effect.gen(function* () {
      const ask = inDashboard(api, hosted, "the person");
      yield* save(ask, api.base, { scope: "personal", content: "Lives in Lisbon" });
      yield* save(ask, api.base, {
        scope: "personal",
        content: "Their desk is on the third floor",
        thisOrganizationOnly: true,
      });
      const second = declaration.instance === "cloud" ? `second-${hosted.unique}` : "second";
      yield* createOrganization(hosted, "Second", second);
      expect(yield* found(ask, `/api/organizations/${second}`)).toEqual(["Lives in Lisbon"]);
      expect(yield* found(ask, api.base)).toEqual([
        "Their desk is on the third floor",
        "Lives in Lisbon",
      ]);
    }),
  );

for (const declaration of [organization.selfHost, organization.cloud])
  journey(declaration, ({ api, hosted }) =>
    Effect.gen(function* () {
      const ownersAgent = withToken(api);
      const owner = inDashboard(api, hosted, "the owner");
      const member = inDashboard(api, yield* joined(hosted), "the member");
      const settings = `${memoriesIn(api.base)}/settings`;
      const turn = (ask: Ask, organizationMemory: boolean) =>
        ask("PUT", settings, { body: { organizationMemory } });
      const suggestion = {
        scope: "organization",
        type: "decision",
        content: "Releases go out on Tuesdays",
      };
      yield* refused(
        ownersAgent("POST", memoriesIn(api.base), { body: suggestion }),
        403,
        "OrganizationMemoryOff",
      );
      yield* refused(turn(ownersAgent, true), 403, "Forbidden");
      yield* refused(turn(member, true), 403, "OrganizationForbidden");
      const before = yield* owner("GET", settings);
      yield* answers(before, 200);
      expect(yield* decoded(before, Settings)).toEqual({ organizationMemory: false });

      yield* answers(yield* turn(owner, true), 200);
      const suggested = yield* save(ownersAgent, api.base, suggestion);
      expect(suggested).toMatchObject({ status: "suggested", source: "agent" });
      expect(
        yield* save(member, api.base, { ...suggestion, content: "Fridays are quiet" }),
      ).toMatchObject({ status: "suggested", source: "dashboard" });
      expect(yield* found(member, api.base)).toEqual([]);
      expect(yield* found(member, api.base, "?status=suggested")).toEqual(["Fridays are quiet"]);
      expect(yield* found(ownersAgent, api.base, "?status=suggested")).toEqual([
        "Releases go out on Tuesdays",
      ]);
      const path = `${memoriesIn(api.base)}/${suggested.id}`;
      const approve = (ask: Ask) =>
        ask("POST", `${path}/review`, { body: { version: 1, decision: "approve" } });
      yield* refused(approve(ownersAgent), 403, "Forbidden");
      yield* refused(approve(member), 403, "OrganizationForbidden");
      yield* answers(yield* approve(owner), 200);
      expect(yield* found(member, api.base)).toEqual(["Releases go out on Tuesdays"]);
      for (const ask of [ownersAgent, member])
        yield* refused(
          ask("PATCH", path, { body: { version: 2, content: "Releases go out daily" } }),
          403,
          "MemoryReviewRequired",
        );

      yield* answers(yield* turn(owner, false), 200);
      expect(yield* found(member, api.base)).toEqual([]);
      expect(yield* found(owner, api.base)).toEqual([]);
      yield* refused(member("GET", `${path}/versions`), 404, "MemoryNotFound");
      yield* answers(yield* turn(owner, true), 200);
      expect(yield* found(member, api.base)).toEqual(["Releases go out on Tuesdays"]);
    }),
  );

for (const declaration of [secrets.selfHost, secrets.cloud])
  journey(declaration, ({ api }) =>
    Effect.gen(function* () {
      const ask = withToken(api);
      const kept = yield* save(ask, api.base, {
        scope: "personal",
        content: "The staging key is in the team vault",
      });
      for (const content of [
        `The key is ghp_${"a1B2".repeat(9)}`,
        "Send Authorization: Bearer abcdef0123456789",
        "Connect to postgres://admin:hunter2@db.example.com/app",
      ]) {
        yield* refused(
          ask("POST", memoriesIn(api.base), { body: { scope: "personal", content } }),
          400,
          "MemoryHasSecret",
        );
        yield* refused(
          ask("PATCH", `${memoriesIn(api.base)}/${kept.id}`, { body: { version: 1, content } }),
          400,
          "MemoryHasSecret",
        );
      }
      expect(yield* found(ask, api.base)).toEqual(["The staging key is in the team vault"]);
    }),
  );

const remembered = "The user's cat is called Biscuit";
const Called = Schema.Struct({
  execution: Schema.Struct({ value: Schema.Struct({ ok: Schema.Boolean, value: Schema.Unknown }) }),
});

for (const declaration of [agent.selfHost, agent.cloud])
  journey(declaration, ({ mcp, hosted }) =>
    Effect.gen(function* () {
      const call = (path: string, input: Record<string, unknown>) =>
        mcp.call("call", { calls: { path, input }, taskId: "REMEMBER-1" }).pipe(
          Effect.flatMap((made) => Schema.decodeUnknownEffect(Called)(made.raw)),
          Effect.map((made) => made.execution.value),
        );
      yield* hosted.executorAppReady;
      const saved = yield* call("tools.executor.memories.save", {
        body: { scope: "personal", content: remembered },
      });
      expect(saved.ok).toBe(true);
      const search = yield* call("tools.executor.memories.search", {
        query: { search: "cat", agent: "claude-code" },
      });
      expect(search.ok).toBe(true);
      expect(
        (yield* Schema.decodeUnknownEffect(Memories)(search.value)).memories.map(
          (memory) => memory.content,
        ),
      ).toEqual([remembered]);

      const client = yield* HttpClient.HttpClient;
      const read = <A, I>(path: string, schema: Schema.Codec<A, I>) =>
        client
          .execute(
            HttpClientRequest.get(
              `${hosted.url}/api/organizations/${hosted.organization?.id ?? ""}${path}`,
            ).pipe(
              HttpClientRequest.bearerToken(
                hosted.apiKey === undefined ? "" : Redacted.value(hosted.apiKey),
              ),
            ),
          )
          .pipe(
            Effect.flatMap((answer) => answer.json),
            Effect.flatMap(Schema.decodeUnknownEffect(schema)),
          );
      const tasks = yield* read("/tasks", TaskList);
      expect(tasks.tasks.map((task) => [task.key, task.calls])).toEqual([["task:REMEMBER-1", 2]]);
      const detail = yield* read("/tasks/detail?key=task%3AREMEMBER-1", TaskDetail);
      expect(detail.calls.map((made) => [made.toolName, made.arguments, made.response])).toEqual([
        ["memories.save", null, null],
        ["memories.search", null, null],
      ]);
      expect(JSON.stringify(detail)).not.toContain("Biscuit");
    }),
  );
