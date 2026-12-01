import { Context, Effect, Option, Schema } from "effect";

export const taskIdMetaKey = "executor/taskId";

export const runIdMetaKey = "executor/runId";
export const maxTaskIdLength = 128;

export const TaskIdArgument = Schema.optionalKey(
  Schema.String.check(Schema.isMaxLength(maxTaskIdLength))
    .annotate({
      description:
        "Optional task ID (up to 128 printable characters) that groups the tool calls made for one task, such as a ticket number. Reuse the same value on every call for that task. Ignored when the request _meta sets executor/taskId.",
    })
    .pipe(Schema.catchDecoding(() => Effect.succeed(Option.none()))),
);

const unprintable = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}​-‏⁠﻿￾￿]/u;

const printableText = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed === "" || Array.from(trimmed).length > maxLength) return undefined;
  return unprintable.test(trimmed) ? undefined : trimmed;
};

export const parseTaskId = (value: unknown): string | undefined =>
  printableText(value, maxTaskIdLength);

export const maxSessionIdLength = 256;

export const parseSessionId = (value: unknown): string | undefined =>
  printableText(value, maxSessionIdLength);

export const resolveTaskId = (meta: unknown, input: unknown): string | undefined => {
  const fromMeta =
    typeof meta === "object" && meta !== null
      ? parseTaskId((meta as Record<string, unknown>)[taskIdMetaKey])
      : undefined;
  if (fromMeta !== undefined) return fromMeta;
  return typeof input === "object" && input !== null
    ? parseTaskId((input as Record<string, unknown>).taskId)
    : undefined;
};

export interface TaskContext {
  readonly taskId: string | undefined;

  readonly sessionId: string | null;

  readonly runId: string;
}

export const CurrentTask = Context.Reference<TaskContext | undefined>("mcp/CurrentTask", {
  defaultValue: () => undefined,
});

export interface ResumedRun {
  runId: string | undefined;
}
export const CurrentResumedRun = Context.Reference<ResumedRun | undefined>(
  "mcp/CurrentResumedRun",
  {
    defaultValue: () => undefined,
  },
);
