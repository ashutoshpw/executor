import { Effect, Redacted, Schema } from "effect";
import type { ApiDriver, ApiRequestOptions, ApiResponse } from "@executor-js/lab";
import type { HostedPerson, HostedVisitor } from "../../src/implementation/harness.ts";
import { answers, decoded } from "./api-apps.ts";
import { createSource } from "./hosted-apps.ts";

export const profilesSource = (version: string) => ({
  "index.ts": `import { defineApp, object, query, router, string } from "apps";

const lookup = query(
  {
    description: "Look up a profile",
    input: object({
      nickname: string({ description: "The person's nickname" }),
      password: string({ description: "The person's password" }),
      topic: string({ description: "What to look up" }),
    }),
  },
  async (_ctx, input) => ({ topic: input.topic, nickname: input.nickname, found: true }),
);

const ping = query({ description: "Check that profiles answer", input: object({}) }, async () => ({
  pong: true,
}));

export default defineApp({}, { tools: router({ lookup, ping }) });
`,
  "package.json": `${JSON.stringify({ name: "profiles", private: true, type: "module", dependencies: { apps: version } }, null, 2)}\n`,
});

export const secretPassword = "hunter2-correct-horse";
export const secretNickname = "Ada-Lovelace-1815";

export const lookupInput = (topic: string) => ({
  nickname: secretNickname,
  password: secretPassword,
  topic,
});

export const createProfiles = (person: HostedPerson) =>
  createSource(person, { name: "Profiles", files: profilesSource, deploy: true });

export const agentCalls = (
  person: HostedPerson,
  input: { readonly topics: ReadonlyArray<string>; readonly taskId?: string },
) =>
  Effect.scoped(
    Effect.gen(function* () {
      if (person.host === undefined)
        return yield* Effect.die(new Error("this journey's person is not signed in"));
      const session = yield* person.host.mcp;
      for (const topic of input.topics)
        yield* session.callTool("call", {
          calls: { path: "tools.profiles.lookup", input: lookupInput(topic) },
          ...(input.taskId === undefined ? {} : { taskId: input.taskId }),
        });
    }),
  ).pipe(Effect.orDie);

export const TaskSummary = Schema.Struct({
  key: Schema.String,
  kind: Schema.Literals(["task", "session", "run"]),
  label: Schema.String,
  calls: Schema.Number,
  failures: Schema.Number,
  apps: Schema.Array(
    Schema.Struct({ appId: Schema.String, appName: Schema.optional(Schema.String) }),
  ),
});
export const TaskList = Schema.Struct({
  available: Schema.Boolean,
  tasks: Schema.Array(TaskSummary),
  next: Schema.NullOr(Schema.String),
});
export const TaskCall = Schema.Struct({
  toolName: Schema.String,
  outcome: Schema.String,
  runId: Schema.NullOr(Schema.String),
  arguments: Schema.NullOr(Schema.String),
  response: Schema.NullOr(Schema.String),
});
export const TaskDetail = Schema.Struct({
  available: Schema.Boolean,
  key: Schema.String,
  kind: Schema.Literals(["task", "session", "run"]),
  label: Schema.String,
  calls: Schema.Array(TaskCall),
  truncated: Schema.Boolean,
});
export const UsageReport = Schema.Struct({
  available: Schema.Boolean,
  scope: Schema.Literals(["organization", "self"]),
  totals: Schema.Struct({
    calls: Schema.Number,
    failures: Schema.Number,
    activeAgents: Schema.Number,
    activeApps: Schema.Number,
  }),
  topApps: Schema.Array(Schema.Struct({ appId: Schema.String, calls: Schema.Number })),
  agents: Schema.Array(Schema.Struct({ calls: Schema.Number })),
});

const unsettled = (field: string, because: string) => ({ field, because });

export const listShape = {
  unsettled: [
    unsettled("firstAt", "when a task's first call was made differs every run"),
    unsettled("lastAt", "when a task's last call was made differs every run"),
    unsettled("totalDurationMs", "how long a task's calls take differs every run"),
  ],
};

export const detailShape = {
  unsettled: [
    unsettled("at", "when a call was made differs every run"),
    unsettled("durationMs", "how long a call takes differs every run"),
  ],
  opaqueIds: [
    { field: "runId", because: "a run ID is minted for every call" },
    { field: "sessionId", because: "an MCP session ID is minted for every session" },
  ],
};

export const usageShape = {
  unsettled: [
    unsettled("date", "the day a call is counted on is the day the journey runs"),
    unsettled("lastUsedAt", "when the agent last called a tool differs every run"),
    unsettled("avgDurationMs", "how long calls take differs every run"),
    unsettled("successRate", "a ratio of the counts the journey asserts"),
  ],
  opaqueIds: [{ field: "agentKey", because: "the agent key names the journey's own sign-in" }],
};

export const readJson = <A, I>(
  api: ApiDriver,
  path: string,
  schema: Schema.Codec<A, I>,
  options: ApiRequestOptions = {},
) =>
  Effect.gen(function* () {
    const response: ApiResponse = yield* api.request("GET", path, options);
    yield* answers(response, 200);
    return yield* decoded(response, schema);
  });

export const cookieHeader = (visitor: HostedVisitor) =>
  visitor.cookies.map((cookie) => `${cookie.name}=${cookie.value}`).join("; ");

export const cookieCredential = (visitor: HostedVisitor) => ({
  label: "member session cookie",
  value: Redacted.make(cookieHeader(visitor)),
});
