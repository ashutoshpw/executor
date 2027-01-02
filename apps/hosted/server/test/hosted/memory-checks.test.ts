import { expect } from "@effect/vitest";
import { hostedTestHost, tests } from "@executor-js/lab";
import { HostedApi } from "@executor-js/hosted-server/contracts";
import { OrganizationId } from "@executor-js/hosted-server/organization";
import { Effect } from "effect";
import declarations from "./memory-checks.verifies.ts";

const sameFact = [
  ["The launch is planned for 14 September 2026", "The launch is planned for 2 October 2026"],
  ["Prefers short answers", "The user likes their answers short"],
  ["Deploys stop on Fridays", "Deploys stop every Friday afternoon"],
  ["Use pnpm, not npm", "Use npm, not pnpm"],
  ["Der Standup ist um 9:30", "Der Standup ist um 10:00"],
] as const;
const otherFact = [
  ["Prefers short answers", "Prefers dark mode"],
  ["Deploys stop on Fridays", "Deploys need a second reviewer"],
  ["The user prefers pnpm over npm", "The user prefers tabs over spaces"],
  ["The launch video is 30 seconds long", "The launch video uses a calm voice"],
  ["Lives in Lisbon", "Works in Lisbon"],
] as const;

const dayMs = 86_400_000;
const dayOf = (date: Date) => date.toISOString().slice(0, 10);

const memoryHost = Effect.gen(function* () {
  const host = yield* hostedTestHost;
  const api = yield* host.api(HostedApi);
  return { api, params: { organization: OrganizationId.make(host.organization.id) } };
});

tests(declarations, {
  "similar-pairs": () =>
    Effect.gen(function* () {
      const { api, params } = yield* memoryHost;
      const answered = yield* Effect.forEach(
        [...sameFact, ...otherFact],
        ([earlier, later], index) =>
          Effect.gen(function* () {
            const own = { scope: "agent", agent: `pair ${index}` } as const;
            yield* api.memories.save({ params, payload: { ...own, content: earlier } });
            const saved = yield* api.memories.save({ params, payload: { ...own, content: later } });
            return saved.similar.map(({ content }) => content);
          }),
        { concurrency: 4 },
      );
      expect(answered).toEqual([
        ...sameFact.map(([earlier]) => [earlier]),
        ...otherFact.map(() => []),
      ]);
    }),
  "check-day": () =>
    Effect.gen(function* () {
      const { api, params } = yield* memoryHost;
      const undated = yield* api.memories.save({
        params,
        payload: { scope: "personal", content: "Never check this" },
      });
      expect(undated.needsChecking).toBe(false);
      const checked = yield* Effect.forEach([-1, 0, 1, 2], (days) =>
        Effect.gen(function* () {
          const reviewOn = dayOf(new Date(undated.createdAt.getTime() + days * dayMs));
          const saved = yield* api.memories.save({
            params,
            payload: { scope: "personal", content: `Check in ${days} days`, reviewOn },
          });
          return { needsChecking: saved.needsChecking, due: reviewOn <= dayOf(saved.createdAt) };
        }),
      );
      expect(checked.map(({ needsChecking }) => needsChecking)).toEqual(
        checked.map(({ due }) => due),
      );
      expect(checked.map(({ needsChecking }) => needsChecking)).toEqual(
        expect.arrayContaining([true, false]),
      );
    }),
});
