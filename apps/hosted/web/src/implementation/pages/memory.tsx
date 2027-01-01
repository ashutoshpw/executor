import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import {
  maxMemorySearchLength,
  type Memory,
  type MemoryScope,
  type MemoryType,
  profileTopic,
} from "@executor-js/hosted-server/memories";
import { Button } from "@executor-js/ui/components/button";
import { Input } from "@executor-js/ui/components/input";
import { LocalTime } from "@executor-js/ui/components/local-time";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@executor-js/ui/components/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@executor-js/ui/components/tabs";
import { EmptyState } from "@executor-js/ui/dashboard/empty-state";
import { productTitle, useDocumentTitle } from "@executor-js/ui/hooks/document-title";
import { useSettled } from "@executor-js/ui/hooks/settle";
import { Link } from "@tanstack/react-router";
import { type Cause, Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useState, type ReactNode } from "react";
import type { HostedError } from "../../contracts/errors.ts";
import {
  exportMemoriesAtom,
  memoriesAtom,
  type MemoriesQuery,
  memoryAgentsAtom,
  memorySettingsAtom,
  memoryTopicsAtom,
  reviewMemoryAtom,
} from "../../contracts/memories.ts";
import type { MemoryTab } from "../../contracts/navigation.ts";
import { HostedFailure } from "../components/dashboard-bindings.tsx";
import {
  MemoryCheck,
  MemoryEditor,
  MemoryHistory,
  MemoryRemoval,
  memoryTypeLabel,
  memoryTypes,
  topicLabel,
} from "../components/memory-dialogs.tsx";
import { useOrganizationRoute } from "../components/organization.tsx";
import { MemoryFrame, MemoryLoading, memoryTitle } from "../components/page-pending.tsx";
import { Section } from "../components/usage-parts.tsx";

const tabs = [
  { id: "personal", label: "Personal" },
  { id: "agents", label: "Agents" },
  { id: "organization", label: "Organization" },
] as const satisfies ReadonlyArray<{ readonly id: MemoryTab; readonly label: string }>;

const everything = "all";
const needsChecking = "Needs checking";

const emptyStates = {
  personal: {
    title: "No personal memories yet",
    text: "Ask a connected agent to remember something about you, or add it here. Only you can see it.",
  },
  agent: {
    title: "No agent notes yet",
    text: "Notes an agent keeps for its own work with you appear here. Only you and that agent can see them.",
  },
  organization: {
    title: "No organization memories yet",
    text: "What every member's agents should know about this organization appears here.",
  },
} as const satisfies Record<MemoryScope, { readonly title: string; readonly text: string }>;

export function MemoryPage({
  tab = "personal",
  onTabChange,
}: {
  readonly tab?: MemoryTab | undefined;
  readonly onTabChange: (tab: MemoryTab) => void;
}) {
  useDocumentTitle(productTitle(memoryTitle));
  return (
    <MemoryFrame>
      <Tabs
        value={tab}
        onValueChange={(value) => {
          const next = tabs.find((item) => item.id === value);
          if (next) onTabChange(next.id);
        }}
        className="gap-4"
      >
        <TabsList variant="line" aria-label="Memory" className="mb-1">
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id} className="flex-none px-3">
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={tab}>
          {tab === "personal" ? (
            <MemoryBrowser key="personal" scope="personal" reviewer={false} />
          ) : tab === "agents" ? (
            <MemoryBrowser key="agent" scope="agent" reviewer={false} />
          ) : (
            <OrganizationMemories />
          )}
        </TabsContent>
      </Tabs>
    </MemoryFrame>
  );
}

function OrganizationMemories() {
  const { organization, role, slug } = useOrganizationRoute();
  const result = useAtomValue(memorySettingsAtom(organization));
  const retry = useAtomRefresh(memorySettingsAtom(organization));
  const settings = AsyncResult.value(result);
  if (Option.isNone(settings) && AsyncResult.isFailure(result))
    return <HostedFailure cause={result.cause} retry={retry} />;
  if (Option.isNone(settings) || role === undefined) return <MemoryLoading />;
  const reviewer = role !== "member";
  if (!settings.value.organizationMemory)
    return (
      <EmptyState
        title="Organization memory is off"
        action={
          reviewer && (
            <Button asChild variant="outline">
              <Link
                to="/org/$organizationSlug/settings"
                params={{ organizationSlug: slug }}
                search={{ tab: "memory" }}
              >
                Open memory settings
              </Link>
            </Button>
          )
        }
      >
        {reviewer
          ? "Turn it on to keep facts that every member's agents can find."
          : "An owner or admin can turn it on in Settings."}
      </EmptyState>
    );
  return <MemoryBrowser key="organization" scope="organization" reviewer={reviewer} />;
}

type Opened =
  | { readonly kind: "add" }
  | { readonly kind: "check" | "edit" | "history" | "delete" | "reject"; readonly memory: Memory };

function MemoryBrowser({
  scope,
  reviewer,
}: {
  readonly scope: MemoryScope;
  readonly reviewer: boolean;
}) {
  const { organization } = useOrganizationRoute();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [type, setType] = useState<MemoryType>();
  const [agent, setAgent] = useState<string>();
  const [topic, setTopic] = useState<string>();
  const [checking, setChecking] = useState(false);
  const [opened, setOpened] = useState<Opened>();
  const [failure, setFailure] = useState<Cause.Cause<HostedError>>();
  const review = useSettled(useAtomSet(reviewMemoryAtom(organization), { mode: "promiseExit" }));
  const reviewing = useAtomValue(reviewMemoryAtom(organization)).waiting;
  const shared = scope === "organization";
  const suggesting = shared && !reviewer;
  const filtered =
    search !== "" || type !== undefined || agent !== undefined || topic !== undefined || checking;
  const clear = () => {
    setTyped("");
    setSearch("");
    setType(undefined);
    setAgent(undefined);
    setTopic(undefined);
    setChecking(false);
  };
  const close = () => setOpened(undefined);
  const approve = async (memory: Memory) => {
    setFailure(undefined);
    const result = await review({
      memory: memory.id,
      version: memory.version,
      decision: "approve",
    });
    if (Exit.isFailure(result)) setFailure(result.cause);
  };
  const query = { organization, scope, search, type, agent, topic, group: undefined };
  const filters = `${search}:${type ?? ""}:${agent ?? ""}:${topic ?? ""}`;
  const open = (kind: "check" | "edit" | "history" | "delete" | "reject") => (memory: Memory) =>
    setOpened({ kind, memory });
  const actions = {
    edit: suggesting ? undefined : open("edit"),
    history: open("history"),
    remove: suggesting ? undefined : open("delete"),
  };
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          className="flex min-w-56 flex-1 gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setSearch(typed.trim());
          }}
        >
          <Input
            type="search"
            aria-label="Search memories"
            placeholder="Search by any word"
            maxLength={maxMemorySearchLength}
            value={typed}
            onChange={(event) => {
              setTyped(event.target.value);
              if (event.target.value === "") setSearch("");
            }}
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
        </form>
        <Select
          value={type ?? everything}
          onValueChange={(value) => setType(memoryTypes.find((item) => item.id === value)?.id)}
        >
          <SelectTrigger aria-label="Filter by type" className="w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={everything}>All types</SelectItem>
            {memoryTypes.map((item) => (
              <SelectItem key={item.id} value={item.id}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {scope === "agent" && <AgentFilter agent={agent} onChange={setAgent} />}
        <ExportButton scope={scope} failed={setFailure} />
        <Button onClick={() => setOpened({ kind: "add" })}>
          {suggesting ? "Suggest a memory" : "Add memory"}
        </Button>
      </div>
      {topic !== undefined && (
        <div className="flex items-center gap-2 text-sm">
          <span>
            Topic: <strong className="font-semibold">{topicLabel(topic)}</strong>
          </span>
          <Button variant="ghost" size="sm" onClick={() => setTopic(undefined)}>
            Show all topics
          </Button>
        </div>
      )}
      {failure && <HostedFailure cause={failure} />}
      {checking && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>
            The date to check these memories has passed. Agents ask before relying on them.
          </span>
          <Button variant="ghost" size="sm" onClick={() => setChecking(false)}>
            Show all memories
          </Button>
        </div>
      )}
      {shared && !checking && (
        <MemoryList
          key={`suggested:${filters}`}
          query={{ ...query, status: "suggested" }}
          title={reviewer ? "Waiting for approval" : "Your suggestions"}
          approve={reviewer ? approve : undefined}
          reviewing={reviewing}
          edit={open("edit")}
          history={open("history")}
          remove={open(reviewer ? "reject" : "delete")}
        />
      )}
      {filtered ? (
        <MemoryList
          key={`active:${filters}:${checking}`}
          query={{
            ...query,
            status: "active",
            group: checking ? "needs-checking" : undefined,
          }}
          title={checking ? needsChecking : shared ? "Shared with every member" : undefined}
          {...actions}
          check={checking && !suggesting ? open("check") : undefined}
          empty={
            <EmptyState
              title={checking ? "Nothing needs checking" : "No matching memories"}
              action={
                <Button variant="outline" onClick={clear}>
                  {checking ? "Show all memories" : "Clear filters"}
                </Button>
              }
            >
              {checking
                ? "Memories appear here when the date to check them has passed."
                : "Search finds memories that contain any of the words."}
            </EmptyState>
          }
        />
      ) : (
        <MemoryGroups
          scope={scope}
          openTopic={setTopic}
          openChecks={() => setChecking(true)}
          {...actions}
        />
      )}
      {opened?.kind === "add" && (
        <MemoryEditor
          scope={scope}
          memory={undefined}
          suggesting={suggesting}
          close={close}
          saved={() => {
            clear();
            close();
          }}
        />
      )}
      {opened?.kind === "edit" && (
        <MemoryEditor
          scope={scope}
          memory={opened.memory}
          suggesting={suggesting}
          close={close}
          saved={close}
        />
      )}
      {opened?.kind === "check" && <MemoryCheck memory={opened.memory} close={close} />}
      {opened?.kind === "history" && <MemoryHistory memory={opened.memory} close={close} />}
      {(opened?.kind === "delete" || opened?.kind === "reject") && (
        <MemoryRemoval
          memory={opened.memory}
          rejecting={opened.kind === "reject"}
          close={close}
          removed={close}
        />
      )}
    </div>
  );
}

function MemoryGroups({
  scope,
  openTopic,
  openChecks,
  ...actions
}: MemoryActions & {
  readonly scope: MemoryScope;
  readonly openTopic: (topic: string) => void;
  readonly openChecks: () => void;
}) {
  const { organization } = useOrganizationRoute();
  const query = {
    organization,
    scope,
    status: "active",
    search: "",
    type: undefined,
    agent: undefined,
    topic: undefined,
    group: undefined,
  } as const satisfies Omit<MemoriesQuery, "offset">;
  const all = memoriesAtom({ ...query, offset: 0 });
  const result = useAtomValue(all);
  const retry = useAtomRefresh(all);
  const found = AsyncResult.value(result);
  if (Option.isNone(found))
    return AsyncResult.isFailure(result) ? (
      <HostedFailure cause={result.cause} retry={retry} />
    ) : (
      <MemoryLoading />
    );
  if (found.value.memories.length === 0)
    return <EmptyState title={emptyStates[scope].title}>{emptyStates[scope].text}</EmptyState>;
  return (
    <>
      {scope === "organization" && (
        <p className="text-sm text-muted-foreground">Shared with every member.</p>
      )}
      <ChecksNotice query={{ ...query, group: "needs-checking" }} open={openChecks} />
      <MemoryList query={{ ...query, group: "preferences" }} title="Preferences" {...actions} />
      <MemoryList query={{ ...query, topic: profileTopic }} title="Profile" {...actions} />
      <TopicList scope={scope} open={openTopic} />
      <MemoryList query={{ ...query, group: "other" }} title="Other" {...actions} />
    </>
  );
}

function ChecksNotice({
  query,
  open,
}: {
  readonly query: Omit<MemoriesQuery, "offset">;
  readonly open: () => void;
}) {
  const atom = memoriesAtom({ ...query, offset: 0 });
  const result = useAtomValue(atom);
  const retry = useAtomRefresh(atom);
  const found = AsyncResult.value(result);
  if (Option.isNone(found))
    return AsyncResult.isFailure(result) ? (
      <HostedFailure cause={result.cause} retry={retry} />
    ) : null;
  const { memories, next } = found.value;
  if (memories.length === 0) return null;
  return (
    <div>
      <Button variant="outline" size="sm" onClick={open}>
        {needsChecking} ({memories.length}
        {next === null ? "" : "+"})
      </Button>
    </div>
  );
}

function TopicList({
  scope,
  open,
}: {
  readonly scope: MemoryScope;
  readonly open: (topic: string) => void;
}) {
  const { organization } = useOrganizationRoute();
  const atom = memoryTopicsAtom({ organization, scope });
  const result = useAtomValue(atom);
  const retry = useAtomRefresh(atom);
  const found = AsyncResult.value(result);
  if (Option.isNone(found))
    return AsyncResult.isFailure(result) ? (
      <HostedFailure cause={result.cause} retry={retry} />
    ) : null;
  const topics = found.value.topics.filter((topic) => topic.name !== profileTopic);
  if (topics.length === 0) return null;
  return (
    <Section title="Topics">
      <ul aria-label="Topics" className="flex flex-wrap gap-2">
        {topics.map((topic) => (
          <li key={topic.name}>
            <Button variant="outline" size="sm" onClick={() => open(topic.name)}>
              {topicLabel(topic.name)} ({topic.memories})
            </Button>
          </li>
        ))}
      </ul>
      {found.value.more && (
        <p className="mt-2 text-xs text-muted-foreground">
          Only the latest topics are listed. Search finds the others.
        </p>
      )}
    </Section>
  );
}

function AgentFilter({
  agent,
  onChange,
}: {
  readonly agent: string | undefined;
  readonly onChange: (agent: string | undefined) => void;
}) {
  const { organization } = useOrganizationRoute();
  const result = useAtomValue(memoryAgentsAtom(organization));
  const agents = Option.match(AsyncResult.value(result), {
    onNone: () => [],
    onSome: (value) => value.agents,
  });
  const choices =
    agent === undefined || agents.some((item) => item.agent === agent)
      ? agents
      : [...agents, { agent, memories: 0 }];
  return (
    <Select
      value={agent === undefined ? everything : `agent:${agent}`}
      onValueChange={(value) =>
        onChange(choices.find((item) => `agent:${item.agent}` === value)?.agent)
      }
    >
      <SelectTrigger aria-label="Filter by agent" className="w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={everything}>All agents</SelectItem>
        {choices.map((item) => (
          <SelectItem key={item.agent} value={`agent:${item.agent}`}>
            {item.agent}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ExportButton({
  scope,
  failed,
}: {
  readonly scope: MemoryScope;
  readonly failed: (cause: Cause.Cause<HostedError> | undefined) => void;
}) {
  const { organization } = useOrganizationRoute();
  const run = useSettled(useAtomSet(exportMemoriesAtom(organization), { mode: "promiseExit" }));
  const exporting = useAtomValue(exportMemoriesAtom(organization)).waiting;
  return (
    <Button
      variant="outline"
      loading={exporting}
      onClick={async () => {
        failed(undefined);
        const result = await run(scope);
        if (Exit.isFailure(result)) {
          failed(result.cause);
          return;
        }
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(result.value.memories, null, 2)], { type: "application/json" }),
        );
        const link = document.createElement("a");
        link.href = url;
        link.download = `executor-${scope}-memories.json`;
        link.click();
        URL.revokeObjectURL(url);
      }}
    >
      Export
    </Button>
  );
}

interface MemoryActions {
  readonly approve?: ((memory: Memory) => Promise<void>) | undefined;
  readonly reviewing?: boolean | undefined;
  readonly check?: ((memory: Memory) => void) | undefined;
  readonly edit?: ((memory: Memory) => void) | undefined;
  readonly history: (memory: Memory) => void;
  readonly remove?: ((memory: Memory) => void) | undefined;
}

function MemoryList({
  query,
  title,
  empty,
  ...actions
}: MemoryActions & {
  readonly query: Omit<MemoriesQuery, "offset">;
  readonly title?: string | undefined;
  readonly empty?: ReactNode;
}) {
  const [offsets, setOffsets] = useState<ReadonlyArray<number>>([0]);
  const first = useAtomValue(memoriesAtom({ ...query, offset: 0 }));
  const retry = useAtomRefresh(memoriesAtom({ ...query, offset: 0 }));
  const page = AsyncResult.value(first);
  if (Option.isNone(page))
    return AsyncResult.isFailure(first) ? (
      <HostedFailure cause={first.cause} retry={retry} />
    ) : empty === undefined ? null : (
      <MemoryLoading />
    );
  if (page.value.memories.length === 0) return empty ?? null;
  const list = (
    <ul
      aria-label={title ?? "Memories"}
      className="divide-y overflow-hidden rounded-[10px] border border-border bg-background"
    >
      {offsets.map((offset, index) => (
        <MemoryChunk
          key={offset}
          query={{ ...query, offset }}
          last={index === offsets.length - 1}
          more={(next) => setOffsets((current) => [...current, next])}
          {...actions}
        />
      ))}
    </ul>
  );
  return title === undefined ? list : <Section title={title}>{list}</Section>;
}

function MemoryChunk({
  query,
  last,
  more,
  ...actions
}: MemoryActions & {
  readonly query: MemoriesQuery;
  readonly last: boolean;
  readonly more: (next: number) => void;
}) {
  const result = useAtomValue(memoriesAtom(query));
  const retry = useAtomRefresh(memoriesAtom(query));
  const page = AsyncResult.value(result);
  if (Option.isNone(page))
    return (
      <li className="p-4">
        {AsyncResult.isFailure(result) ? (
          <HostedFailure cause={result.cause} retry={retry} />
        ) : (
          <span role="status" className="text-sm text-muted-foreground">
            Loading memories…
          </span>
        )}
      </li>
    );
  const { memories, next } = page.value;
  return (
    <>
      {memories.map((memory) => (
        <MemoryRow key={memory.id} memory={memory} {...actions} />
      ))}
      {last && next !== null && (
        <li className="p-3 text-center">
          <Button variant="outline" size="sm" onClick={() => more(next)}>
            Load more
          </Button>
        </li>
      )}
    </>
  );
}

const savedBy = (memory: Memory) => {
  const agent = memory.source === "agent" ? (memory.sourceAgent ?? "an agent") : undefined;
  if (memory.scope !== "organization") return agent ?? "you";
  const author = memory.author === null ? "a former member" : memory.author.name || "a member";
  return agent === undefined ? author : `${author} through ${agent}`;
};

function MemoryRow({
  memory,
  approve,
  reviewing,
  check,
  edit,
  history,
  remove,
}: MemoryActions & { readonly memory: Memory }) {
  const name = memory.content.length > 60 ? `${memory.content.slice(0, 60)}…` : memory.content;
  const details = [
    memoryTypeLabel(memory.type),
    ...(memory.topic === null ? [] : [`Topic: ${topicLabel(memory.topic)}`]),
    ...(memory.scope === "agent" && memory.agent !== null ? [`For ${memory.agent}`] : []),
    `Saved by ${savedBy(memory)}${memory.savedIn === null ? "" : ` in ${memory.savedIn.name}`}`,
    ...(memory.scope !== "organization" && memory.thisOrganizationOnly
      ? ["Only in this organization"]
      : []),
    ...(memory.reviewOn === null
      ? []
      : [`${memory.needsChecking ? "Needs checking since" : "Check again on"} ${memory.reviewOn}`]),
  ];
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-4 py-3">
      <div className="min-w-0 flex-1 basis-72">
        <p className="text-sm break-words whitespace-pre-wrap">{memory.content}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {details.join(" · ")} · Updated <LocalTime value={memory.updatedAt} />
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {approve && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Approve ${name}`}
            disabled={reviewing}
            onClick={() => void approve(memory)}
          >
            Approve
          </Button>
        )}
        {check && (
          <Button
            variant="outline"
            size="sm"
            aria-label={`Still correct: ${name}`}
            onClick={() => check(memory)}
          >
            Still correct
          </Button>
        )}
        {edit && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Edit ${name}`}
            onClick={() => edit(memory)}
          >
            Edit
          </Button>
        )}
        {memory.version > 1 && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Versions of ${name}`}
            onClick={() => history(memory)}
          >
            Versions
          </Button>
        )}
        {remove && (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`${approve ? "Reject" : "Delete"} ${name}`}
            onClick={() => remove(memory)}
          >
            {approve ? "Reject" : "Delete"}
          </Button>
        )}
      </div>
    </li>
  );
}
