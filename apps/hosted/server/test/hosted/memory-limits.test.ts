import { expect } from "@effect/vitest";
import { hostedTestHost, tests } from "@executor-js/lab";
import { HostedApi } from "@executor-js/hosted-server/contracts";
import type { NewMemory } from "@executor-js/hosted-server/memories";
import { OrganizationId } from "@executor-js/hosted-server/organization";
import { Effect } from "effect";
import declarations from "./memory-limits.verifies.ts";

const many = (total: number, memory: (index: number) => Omit<NewMemory, "scope">) =>
  Array.from({ length: total }, (_, index) => ({
    scope: "personal" as const,
    ...memory(index),
  }));

tests(declarations, {
  "brief-stays-short": () =>
    Effect.gen(function* () {
      const host = yield* hostedTestHost;
      const api = yield* host.api(HostedApi);
      const params = { organization: OrganizationId.make(host.organization.id) };
      yield* Effect.forEach(
        [
          ...many(26, (index) => ({ type: "preference", content: `Prefers option ${index}` })),
          ...many(3, (index) => ({ topic: "profile", content: `${index}`.repeat(1500) })),
          ...many(31, (index) => ({ topic: `subject ${index}`, content: `Detail ${index}` })),
        ],
        (payload) => api.memories.save({ params, payload }),
        { concurrency: 8, discard: true },
      );
      const brief = yield* api.memories.brief({ params, query: {} });
      expect(brief.preferences.memories).toHaveLength(25);
      expect(brief.preferences.more).toBe(true);
      expect(brief.profile.memories.map(({ content }) => content.length)).toEqual([1500, 1500]);
      expect(brief.profile.more).toBe(true);
      expect(brief.topics).toHaveLength(30);
      expect(brief.moreTopics).toBe(true);
      expect(brief.otherMemories).toBe(0);
    }),
});
