import { Effect, Layer } from "effect";
import { HttpServerRequest } from "effect/http";
import { McpSchema, McpServer } from "effect/ai";
import {
  CurrentResumedRun,
  CurrentTask,
  parseSessionId,
  resolveTaskId,
  runIdMetaKey,
  taskIdMetaKey,
  type ResumedRun,
  type TaskContext,
} from "../contracts/task.ts";

export const withRunMeta = (
  result: McpSchema.CallToolResult,
  task: TaskContext,
): McpSchema.CallToolResult =>
  new McpSchema.CallToolResult({
    ...result,
    _meta: {
      ...result._meta,
      [runIdMetaKey]: task.runId,
      ...(task.taskId === undefined ? {} : { [taskIdMetaKey]: task.taskId }),
    },
  });

export const taskContextLayer: Layer.Layer<McpServer.McpServer, never, McpServer.McpServer> =
  Layer.effect(
    McpServer.McpServer,
    Effect.gen(function* () {
      const base = yield* McpServer.McpServer;
      const addTool: (typeof base)["addTool"] = (options) =>
        base.addTool({
          ...options,
          handle: (payload) =>
            Effect.gen(function* () {
              const context = yield* McpSchema.McpRequestContext;
              const request = yield* Effect.serviceOption(HttpServerRequest.HttpServerRequest);
              const header =
                request._tag === "Some" ? request.value.headers["mcp-session-id"] : undefined;
              const task: TaskContext = {
                taskId: resolveTaskId(context.requestMetadata, payload),
                sessionId: parseSessionId(header) ?? null,
                runId: crypto.randomUUID(),
              };
              const resumed: ResumedRun = { runId: undefined };
              const result = yield* options
                .handle(payload)
                .pipe(
                  Effect.provideService(CurrentTask, task),
                  Effect.provideService(CurrentResumedRun, resumed),
                );

              return result instanceof McpSchema.CallToolResult
                ? withRunMeta(result, { ...task, runId: resumed.runId ?? task.runId })
                : result;
            }),
        });

      return Object.defineProperties(
        {},
        {
          ...Object.getOwnPropertyDescriptors(base),
          addTool: { value: addTool, enumerable: true },
        },
      ) as typeof base;
    }),
  );
