import { acknowledge, acknowledgedQuery } from "@executor-js/ui/contracts/mutations";
import { hydrated } from "@executor-js/ui/contracts/http";
import { revalidated } from "@executor-js/ui/contracts/refresh";
import { settles } from "@executor-js/ui/hooks/settle";
import type {
  MemoryChange,
  MemoryGroup,
  MemoryId,
  MemoryScope,
  MemorySettings,
  MemoryStatus,
  MemoryType,
  NewMemory,
} from "@executor-js/hosted-server/memories";
import type { OrganizationReference } from "@executor-js/hosted-server/organization";
import { Data, Effect } from "effect";
import { Atom, Reactivity } from "effect/reactivity";
import { HostedClient } from "./api.ts";

const memoryKeys = (organization: OrganizationReference) => ({ memories: [organization] });

const refreshing =
  (organization: OrganizationReference) =>
  <A, E, R>(change: Effect.Effect<A, E, R>) =>
    Effect.ensuring(change, Reactivity.invalidate(memoryKeys(organization)));

class MemoriesKey extends Data.Class<{
  readonly organization: OrganizationReference;
  readonly scope: MemoryScope;
  readonly status: MemoryStatus;
  readonly search: string;
  readonly type: MemoryType | undefined;
  readonly agent: string | undefined;
  readonly topic: string | undefined;
  readonly group: MemoryGroup | undefined;
  readonly offset: number;
}> {}

const pages = Atom.family((key: MemoriesKey) =>
  HostedClient.query("memories", "search", {
    ...hydrated({
      params: { organization: key.organization },
      query: {
        scope: key.scope,
        status: key.status,
        offset: key.offset,
        ...(key.search === "" ? {} : { search: key.search }),
        ...(key.type === undefined ? {} : { type: key.type }),
        ...(key.agent === undefined ? {} : { agent: key.agent }),
        ...(key.topic === undefined ? {} : { topic: key.topic }),
        ...(key.group === undefined ? {} : { group: key.group }),
      },
    }),
    reactivityKeys: memoryKeys(key.organization),
  }).pipe(revalidated, settles, acknowledgedQuery),
);
export type MemoriesQuery = ConstructorParameters<typeof MemoriesKey>[0];
export const memoriesAtom = (key: MemoriesQuery) => pages(new MemoriesKey(key));

export const memoryAgentsAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.query("memories", "agents", {
    ...hydrated({ params: { organization } }),
    reactivityKeys: memoryKeys(organization),
  }).pipe(revalidated, settles, acknowledgedQuery),
);

class TopicsKey extends Data.Class<{
  readonly organization: OrganizationReference;
  readonly scope: MemoryScope;
}> {}
const topics = Atom.family((key: TopicsKey) =>
  HostedClient.query("memories", "topics", {
    ...hydrated({ params: { organization: key.organization }, query: { scope: key.scope } }),
    reactivityKeys: memoryKeys(key.organization),
  }).pipe(revalidated, settles, acknowledgedQuery),
);
export const memoryTopicsAtom = (key: ConstructorParameters<typeof TopicsKey>[0]) =>
  topics(new TopicsKey(key));

class VersionsKey extends Data.Class<{
  readonly organization: OrganizationReference;
  readonly memory: MemoryId;
  readonly version: number;
}> {}
const versions = Atom.family((key: VersionsKey) =>
  HostedClient.query(
    "memories",
    "versions",
    hydrated({ params: { organization: key.organization, memory: key.memory }, query: {} }),
  ).pipe(revalidated, settles, acknowledgedQuery),
);
export const memoryVersionsAtom = (key: ConstructorParameters<typeof VersionsKey>[0]) =>
  versions(new VersionsKey(key));

export const memorySettingsAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.query("memories", "settings", hydrated({ params: { organization } })).pipe(
    revalidated,
    settles,
    acknowledgedQuery,
  ),
);

export const saveMemorySettingsAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((payload: MemorySettings, get) =>
    Effect.flatMap(HostedClient, (client) =>
      client.memories.updateSettings({ params: { organization }, payload }),
    ).pipe(
      Effect.tap((saved) =>
        Effect.sync(() => acknowledge(get, memorySettingsAtom(organization), () => saved)),
      ),
    ),
  ),
);

export const saveMemoryAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((payload: NewMemory) =>
    Effect.flatMap(HostedClient, (client) =>
      client.memories.save({ params: { organization }, payload }),
    ).pipe(refreshing(organization)),
  ),
);

export const updateMemoryAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((input: { readonly memory: MemoryId; readonly change: MemoryChange }) =>
    Effect.flatMap(HostedClient, (client) =>
      client.memories.update({
        params: { organization, memory: input.memory },
        payload: input.change,
      }),
    ).pipe(refreshing(organization)),
  ),
);

export const deleteMemoryAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((memory: MemoryId) =>
    Effect.flatMap(HostedClient, (client) =>
      client.memories.delete({ params: { organization, memory }, query: {} }),
    ).pipe(refreshing(organization)),
  ),
);

export const reviewMemoryAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn(
    (input: {
      readonly memory: MemoryId;
      readonly version: number;
      readonly decision: "approve" | "reject";
    }) =>
      Effect.flatMap(HostedClient, (client) =>
        client.memories.review({
          params: { organization, memory: input.memory },
          payload: { version: input.version, decision: input.decision },
        }),
      ).pipe(refreshing(organization)),
  ),
);

export const exportMemoriesAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((scope: MemoryScope) =>
    Effect.flatMap(HostedClient, (client) =>
      client.memories.export({ params: { organization }, query: { scope } }),
    ),
  ),
);
