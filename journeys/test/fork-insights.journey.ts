import { expect } from "@effect/vitest";
import type { ApiDriver, McpDriver } from "@executor-js/lab";
import { Effect, Redacted, Schema } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";
import { journey, type HostedPerson } from "../src/implementation/harness.ts";
import {
  maskedNamesCloud,
  maskedNamesSelfHost,
  mcpTaskCloud,
  mcpTaskSelfHost,
  ownUsageApi,
  settingsCloud,
  settingsSelfHost,
  tasksApi,
  usageApi,
} from "../src/journeys/fork-insights.ts";
import { answers, decoded } from "./support/api-apps.ts";
import {
  agentCalls,
  cookieCredential,
  createProfiles,
  detailShape,
  listShape,
  lookupInput,
  readJson,
  secretNickname,
  secretPassword,
  TaskDetail,
  TaskList,
  UsageReport,
  usageShape,
} from "./support/fork-insights.ts";

const Settings = Schema.Struct({
  recordArguments: Schema.Boolean,
  recordResponses: Schema.Boolean,
  retentionDays: Schema.Literals([7, 30, 90]),
  extraMaskedKeys: Schema.Array(Schema.String),
  available: Schema.Boolean,
});
const Tagged = Schema.Struct({ _tag: Schema.String });

const settingsPath = (api: ApiDriver) => `${api.base}/task-insights-settings`;

const readSettings = (api: ApiDriver) =>
  Effect.gen(function* () {
    const read = yield* api.request("GET", settingsPath(api));
    yield* answers(read, 200);
    return yield* decoded(read, Settings);
  });

const save = (
  api: ApiDriver,
  settings: {
    readonly recordArguments: boolean;
    readonly recordResponses: boolean;
    readonly retentionDays: 7 | 30 | 90;
    readonly extraMaskedKeys: ReadonlyArray<string>;
  },
) => api.request("PUT", settingsPath(api), { body: settings });

const settingsBody = (api: ApiDriver) =>
  Effect.gen(function* () {
    const defaults = yield* readSettings(api);
    expect(defaults).toMatchObject({
      recordArguments: true,
      recordResponses: true,
      retentionDays: 30,
      extraMaskedKeys: [],
    });
    const saved = yield* save(api, {
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", " Customer ID ", "customer id", ""],
    });
    yield* answers(saved, 200);
    expect(yield* decoded(saved, Settings)).toMatchObject({
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", "Customer ID"],
    });
    const reread = yield* readSettings(api);
    expect(reread).toMatchObject({
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", "Customer ID"],
    });
  });

journey(settingsCloud, ({ api }) => settingsBody(api));
journey(settingsSelfHost, ({ api }) => settingsBody(api));

const maskedNamesBody = (api: ApiDriver) =>
  Effect.gen(function* () {
    const kept = {
      recordArguments: true,
      recordResponses: false,
      retentionDays: 7,
      extraMaskedKeys: ["nickname"],
    } as const;
    yield* answers(yield* save(api, kept), 200);
    const unchanged = (expected: Schema.Schema.Type<typeof Settings>) =>
      readSettings(api).pipe(Effect.map((now) => expect(now).toEqual(expected)));
    const before = yield* readSettings(api);
    expect(before).toMatchObject(kept);

    const names = (count: number) =>
      Array.from({ length: count }, (_, index) => `name-${index + 1}`);
    const tooMany = yield* save(api, { ...kept, extraMaskedKeys: names(51) });
    yield* answers(tooMany, 400);
    expect((yield* decoded(tooMany, Tagged))._tag).toBe("TaskInsightsSettingsInvalid");
    yield* unchanged(before);

    const tooLong = yield* save(api, { ...kept, extraMaskedKeys: ["x".repeat(65)] });
    yield* answers(tooLong, 400);
    expect((yield* decoded(tooLong, Tagged))._tag).toBe("TaskInsightsSettingsInvalid");
    yield* unchanged(before);

    const longest = "y".repeat(64);
    const edge = yield* save(api, { ...kept, extraMaskedKeys: [longest] });
    yield* answers(edge, 200);
    expect((yield* readSettings(api)).extraMaskedKeys).toEqual([longest]);

    const fifty = yield* save(api, { ...kept, extraMaskedKeys: names(50) });
    yield* answers(fifty, 200);
    expect((yield* readSettings(api)).extraMaskedKeys).toEqual(names(50));
  });

journey(maskedNamesCloud, ({ api }) => maskedNamesBody(api));
journey(maskedNamesSelfHost, ({ api }) => maskedNamesBody(api));

const taskKey = (taskId: string) => `task:${taskId}`;
const detailPath = (api: ApiDriver, key: string) =>
  `${api.base}/tasks/detail?key=${encodeURIComponent(key)}`;

const tasksBody = (api: ApiDriver, hosted: HostedPerson) =>
  Effect.gen(function* () {
    yield* answers(
      yield* save(api, {
        recordArguments: true,
        recordResponses: true,
        retentionDays: 30,
        extraMaskedKeys: ["nickname"],
      }),
      200,
    );
    const none = yield* readJson(api, `${api.base}/tasks`, TaskList, listShape);
    expect(none).toMatchObject({ available: true, tasks: [] });
    yield* createProfiles(hosted);
    yield* agentCalls(hosted, { topics: ["plants", "tea", "books"], taskId: "TICKET-7" });
    const listed = yield* readJson(api, `${api.base}/tasks`, TaskList, listShape);
    expect(listed.available).toBe(true);
    expect(listed.tasks).toHaveLength(1);
    expect(listed.tasks[0]).toMatchObject({
      key: taskKey("TICKET-7"),
      kind: "task",
      label: "TICKET-7",
      calls: 3,
      failures: 0,
    });
    expect(listed.tasks[0]?.apps.map((app) => app.appName)).toEqual(["Profiles"]);
    const detail = yield* readJson(
      api,
      detailPath(api, taskKey("TICKET-7")),
      TaskDetail,
      detailShape,
    );
    expect(detail).toMatchObject({ key: taskKey("TICKET-7"), kind: "task", truncated: false });
    expect(detail.calls.map((call) => [call.toolName, call.outcome])).toEqual([
      ["lookup", "success"],
      ["lookup", "success"],
      ["lookup", "success"],
    ]);
    const shown = JSON.stringify(detail);
    expect(shown).not.toContain(secretPassword);
    expect(shown).not.toContain(secretNickname);
    for (const [index, topic] of ["plants", "tea", "books"].entries()) {
      const call = detail.calls[index];
      expect(call?.arguments).toContain(topic);
      expect(call?.arguments).toContain("[masked]");
      expect(call?.response).toContain(topic);
      expect(call?.response).toContain("[masked]");
    }
  });

journey(tasksApi.cloud, ({ api, hosted }) => tasksBody(api, hosted));
journey(tasksApi.selfHost, ({ api, hosted }) => tasksBody(api, hosted));

const usageBody = (api: ApiDriver, hosted: HostedPerson) =>
  Effect.gen(function* () {
    const before = yield* readJson(api, `${api.base}/usage`, UsageReport, usageShape);
    expect(before).toMatchObject({
      available: true,
      scope: "organization",
      totals: { calls: 0, failures: 0, activeAgents: 0, activeApps: 0 },
    });
    yield* createProfiles(hosted);
    yield* agentCalls(hosted, { topics: ["plants", "tea"] });
    const after = yield* readJson(api, `${api.base}/usage`, UsageReport, usageShape);
    expect(after).toMatchObject({
      available: true,
      scope: "organization",
      totals: { calls: 2, failures: 0, activeAgents: 1, activeApps: 1 },
    });
    expect(after.topApps.map((app) => app.calls)).toEqual([2]);
    expect(after.agents.map((agent) => agent.calls)).toEqual([2]);
  });

journey(usageApi.cloud, ({ api, hosted }) => usageBody(api, hosted));
journey(usageApi.selfHost, ({ api, hosted }) => usageBody(api, hosted));

const ownUsageBody = (api: ApiDriver, hosted: HostedPerson) =>
  Effect.gen(function* () {
    yield* createProfiles(hosted);
    yield* agentCalls(hosted, { topics: ["plants"] });
    const member = yield* hosted.invitee(yield* hosted.invite("member"), { join: true });
    const credential = cookieCredential(member);
    const own = yield* readJson(api, `${api.base}/usage`, UsageReport, {
      ...usageShape,
      credential: "none",
      headers: { cookie: Redacted.value(credential.value) },
      hides: [credential],
    });
    expect(own).toMatchObject({
      available: true,
      scope: "self",
      totals: { calls: 0, activeAgents: 0, activeApps: 0 },
    });
    const everyone = yield* readJson(api, `${api.base}/usage`, UsageReport, usageShape);
    expect(everyone).toMatchObject({ scope: "organization", totals: { calls: 1 } });
  });

journey(ownUsageApi.cloud, ({ api, hosted }) => ownUsageBody(api, hosted));
journey(ownUsageApi.selfHost, ({ api, hosted }) => ownUsageBody(api, hosted));

const RunMeta = Schema.Struct({
  "executor/taskId": Schema.String,
  "executor/runId": Schema.NonEmptyString,
});

const mcpTaskBody = (mcp: McpDriver, hosted: HostedPerson) =>
  Effect.gen(function* () {
    yield* createProfiles(hosted);
    const called = yield* mcp.call("call", {
      calls: { path: "tools.profiles.lookup", input: lookupInput("plants") },
      taskId: "TICKET-9",
    });
    expect(called.isError).toBe(false);
    const first = yield* Schema.decodeUnknownEffect(RunMeta)(called.meta);
    expect(first["executor/taskId"]).toBe("TICKET-9");
    const executed = yield* mcp.call("execute", {
      code: `return await tools.profiles.lookup(${JSON.stringify(lookupInput("tea"))});`,
      taskId: "TICKET-9",
    });
    expect(executed.isError).toBe(false);
    const second = yield* Schema.decodeUnknownEffect(RunMeta)(executed.meta);
    expect(second["executor/taskId"]).toBe("TICKET-9");
    expect(second["executor/runId"]).not.toBe(first["executor/runId"]);

    const client = yield* HttpClient.HttpClient;
    const organization = hosted.organization?.id ?? "";
    const answer = yield* client.execute(
      HttpClientRequest.get(`${hosted.url}/api/organizations/${organization}/tasks`).pipe(
        HttpClientRequest.bearerToken(
          hosted.apiKey === undefined ? "" : Redacted.value(hosted.apiKey),
        ),
      ),
    );
    expect(answer.status).toBe(200);
    const listed = yield* Schema.decodeUnknownEffect(TaskList)(yield* answer.json);
    expect(listed.tasks.map((task) => [task.key, task.calls])).toEqual([["task:TICKET-9", 2]]);
  });

journey(mcpTaskCloud, ({ mcp, hosted }) => mcpTaskBody(mcp, hosted));
journey(mcpTaskSelfHost, ({ mcp, hosted }) => mcpTaskBody(mcp, hosted));
