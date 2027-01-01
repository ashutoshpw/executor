import { expect } from "@effect/vitest";
import { property, tests } from "@executor-js/lab";
import { OwnerId } from "@executor-js/sdk/core";
import { Effect, Schema } from "effect";
import { CurrentUserId } from "../src/contracts/auth.ts";
import { CurrentOrganization, OrganizationId } from "../src/contracts/organization.ts";
import { UsageStore, type UsageToolCall } from "../src/contracts/usage.ts";
import { recordToolCall } from "../src/implementation/usage.ts";
import declarations from "./usage-memory-count.verifies.ts";

const text = "Prefers green tea";

tests(declarations, {
  "stores-only-the-number": property(
    {
      found: Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 100 })),
      toolName: Schema.Literals([
        "memories.search",
        "memories.brief",
        "memories.export",
        "memories.save",
      ]),
      outcome: Schema.Literals(["success", "failure"]),
    },
    ({ found, toolName, outcome }, { reached }) =>
      Effect.gen(function* () {
        reached(`${toolName} ${outcome}`);
        const calls: Array<UsageToolCall> = [];
        const memories = Array.from({ length: found }, () => ({ content: text }));
        yield* recordToolCall({
          appId: "app_lab",
          toolName,
          outcome,
          durationMs: 1,
          arguments: { query: { search: text } },
          ...(outcome === "success"
            ? {
                response: {
                  value:
                    toolName === "memories.brief"
                      ? { preferences: { memories }, profile: { memories: [] } }
                      : toolName === "memories.save"
                        ? { content: text, similar: memories }
                        : { memories },
                },
              }
            : {}),
        }).pipe(
          Effect.provideService(CurrentUserId, "user_lab"),
          Effect.provideService(CurrentOrganization, {
            organization: OrganizationId.make("org_lab"),
            owner: OwnerId.make("own_lab"),
            role: "member",
          }),
          Effect.provideService(UsageStore, {
            ...(yield* UsageStore),
            available: true,
            record: (call) =>
              Effect.sync(() => {
                calls.push(call);
              }),
          }),
        );
        expect(calls.map((call) => call.resultCount)).toEqual([
          toolName !== "memories.export" && outcome === "success" ? found : undefined,
        ]);
        expect(JSON.stringify(calls)).not.toContain(text);
      }),
    {
      mustReach: [
        "memories.search success",
        "memories.brief success",
        "memories.search failure",
        "memories.save success",
        "memories.export success",
      ],
    },
  ),
});
