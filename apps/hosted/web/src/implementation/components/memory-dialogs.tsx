import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import {
  maxAgentNameLength,
  maxMemoryLength,
  maxTopicNameLength,
  type Memory,
  type MemoryScope,
  type MemoryType,
  profileTopic,
} from "@executor-js/hosted-server/memories";
import { Button } from "@executor-js/ui/components/button";
import { Checkbox } from "@executor-js/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@executor-js/ui/components/dialog";
import { Input } from "@executor-js/ui/components/input";
import { LocalTime } from "@executor-js/ui/components/local-time";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@executor-js/ui/components/select";
import { Textarea } from "@executor-js/ui/components/textarea";
import { useSettled } from "@executor-js/ui/hooks/settle";
import { type Cause, Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useId, useState } from "react";
import type { HostedError } from "../../contracts/errors.ts";
import {
  deleteMemoryAtom,
  memoryTopicsAtom,
  memoryVersionsAtom,
  reviewMemoryAtom,
  saveMemoryAtom,
  updateMemoryAtom,
} from "../../contracts/memories.ts";
import { HostedFailure } from "./dashboard-bindings.tsx";
import { useOrganizationRoute } from "./organization.tsx";

export const memoryTypes: ReadonlyArray<{ readonly id: MemoryType; readonly label: string }> = [
  { id: "preference", label: "Preference" },
  { id: "fact", label: "Fact" },
  { id: "decision", label: "Decision" },
  { id: "procedure", label: "Procedure" },
];
export const memoryTypeLabel = (type: MemoryType) =>
  memoryTypes.find((item) => item.id === type)?.label ?? type;

export const topicLabel = (topic: string) => {
  const words = topic.replaceAll("-", " ");
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
};

const addTitles = {
  personal: "Add a personal memory",
  agent: "Add a note for an agent",
  organization: "Add an organization memory",
} as const satisfies Record<MemoryScope, string>;

const audiences = {
  personal: "Only you see it, through any agent you connect.",
  agent: "Only you and this agent see it.",
  organization: "Every member of this organization sees it.",
} as const satisfies Record<MemoryScope, string>;

export function MemoryEditor({
  scope,
  memory,
  suggesting,
  close,
  saved,
}: {
  readonly scope: MemoryScope;
  readonly memory: Memory | undefined;
  readonly suggesting: boolean;
  readonly close: () => void;
  readonly saved: () => void;
}) {
  const { organization } = useOrganizationRoute();
  const save = useSettled(useAtomSet(saveMemoryAtom(organization), { mode: "promiseExit" }));
  const update = useSettled(useAtomSet(updateMemoryAtom(organization), { mode: "promiseExit" }));
  const saving = useAtomValue(saveMemoryAtom(organization)).waiting;
  const updating = useAtomValue(updateMemoryAtom(organization)).waiting;
  const pending = saving || updating;
  const id = useId();
  const [content, setContent] = useState(memory?.content ?? "");
  const [type, setType] = useState<MemoryType>(memory?.type ?? "fact");
  const [topic, setTopic] = useState(memory?.topic == null ? "" : topicLabel(memory.topic));
  const topics = Option.match(
    AsyncResult.value(useAtomValue(memoryTopicsAtom({ organization, scope }))),
    { onNone: () => [], onSome: (value) => value.topics.map((item) => item.name) },
  );
  const [agent, setAgent] = useState("");
  const [reviewOn, setReviewOn] = useState(memory?.reviewOn ?? "");
  const [only, setOnly] = useState(memory?.thisOrganizationOnly ?? false);
  const [failure, setFailure] = useState<Cause.Cause<HostedError>>();
  const needsAgent = scope === "agent" && memory === undefined;
  const ready = content.trim() !== "" && (!needsAgent || agent.trim() !== "");
  const title =
    memory !== undefined ? "Edit memory" : suggesting ? "Suggest a memory" : addTitles[scope];
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>
          {suggesting
            ? "An owner or admin approves it before other members see it."
            : audiences[scope]}{" "}
          Never save passwords, keys or tokens.
        </DialogDescription>
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!ready || pending) return;
            setFailure(undefined);
            const fields = {
              content,
              type,
              topic: topic.trim() === "" ? null : topic.trim(),
              reviewOn: reviewOn === "" ? null : reviewOn,
              ...(scope === "organization" ? {} : { thisOrganizationOnly: only }),
            };
            const result: Exit.Exit<unknown, HostedError> =
              memory === undefined
                ? await save({ scope, ...fields, ...(needsAgent ? { agent } : {}) })
                : await update({
                    memory: memory.id,
                    change: { version: memory.version, ...fields },
                  });
            if (Exit.isFailure(result)) setFailure(result.cause);
            else saved();
          }}
        >
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-content`} className="text-[13px] font-medium">
              What to remember
            </label>
            <Textarea
              id={`${id}-content`}
              value={content}
              maxLength={maxMemoryLength}
              placeholder="One fact, such as: Prefers pnpm over npm"
              disabled={pending}
              onChange={(event) => setContent(event.target.value)}
            />
          </div>
          {needsAgent && (
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-agent`} className="text-[13px] font-medium">
                Agent
              </label>
              <Input
                id={`${id}-agent`}
                value={agent}
                maxLength={maxAgentNameLength}
                placeholder="claude-code"
                disabled={pending}
                onChange={(event) => setAgent(event.target.value)}
              />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-type`} className="text-[13px] font-medium">
                Type
              </label>
              <Select
                value={type}
                disabled={pending}
                onValueChange={(value) =>
                  setType(memoryTypes.find((item) => item.id === value)?.id ?? type)
                }
              >
                <SelectTrigger id={`${id}-type`} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {memoryTypes.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <label htmlFor={`${id}-review`} className="text-[13px] font-medium">
                Check again on (optional)
              </label>
              <Input
                id={`${id}-review`}
                type="date"
                value={reviewOn}
                disabled={pending}
                onChange={(event) => setReviewOn(event.target.value)}
              />
            </div>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-topic`} className="text-[13px] font-medium">
              Topic (optional)
            </label>
            <Input
              id={`${id}-topic`}
              list={`${id}-topics`}
              value={topic}
              maxLength={maxTopicNameLength}
              placeholder="Profile, or a subject such as Deploys"
              disabled={pending}
              onChange={(event) => setTopic(event.target.value)}
            />
            <datalist id={`${id}-topics`}>
              {[...new Set([profileTopic, ...topics])].map((name) => (
                <option key={name} value={topicLabel(name)} />
              ))}
            </datalist>
          </div>
          {scope !== "organization" && (
            <div className="flex items-center gap-2.5">
              <Checkbox
                id={`${id}-only`}
                checked={only}
                disabled={pending}
                onCheckedChange={(next) => setOnly(next === true)}
              />
              <label htmlFor={`${id}-only`} className="text-[13px]">
                Use it only in this organization
              </label>
            </div>
          )}
          {failure && <HostedFailure cause={failure} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" loading={pending} disabled={!ready}>
              {suggesting && memory === undefined ? "Suggest" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MemoryCheck({
  memory,
  close,
}: {
  readonly memory: Memory;
  readonly close: () => void;
}) {
  const { organization } = useOrganizationRoute();
  const update = useSettled(useAtomSet(updateMemoryAtom(organization), { mode: "promiseExit" }));
  const pending = useAtomValue(updateMemoryAtom(organization)).waiting;
  const id = useId();
  const [reviewOn, setReviewOn] = useState("");
  const [failure, setFailure] = useState<Cause.Cause<HostedError>>();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent>
        <DialogTitle>Is this still correct?</DialogTitle>
        <DialogDescription>
          Choose the next day to check it, or leave the date empty to never ask again.
        </DialogDescription>
        <blockquote className="max-h-48 overflow-y-auto border-l-2 pl-3 text-sm break-words whitespace-pre-wrap">
          {memory.content}
        </blockquote>
        <form
          className="grid gap-4"
          onSubmit={async (event) => {
            event.preventDefault();
            if (pending) return;
            setFailure(undefined);
            const result = await update({
              memory: memory.id,
              change: { version: memory.version, reviewOn: reviewOn === "" ? null : reviewOn },
            });
            if (Exit.isFailure(result)) setFailure(result.cause);
            else close();
          }}
        >
          <div className="grid gap-1.5">
            <label htmlFor={`${id}-review`} className="text-[13px] font-medium">
              Check again on (optional)
            </label>
            <Input
              id={`${id}-review`}
              type="date"
              value={reviewOn}
              disabled={pending}
              onChange={(event) => setReviewOn(event.target.value)}
            />
          </div>
          {failure && <HostedFailure cause={failure} />}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={close}>
              Cancel
            </Button>
            <Button type="submit" loading={pending}>
              Still correct
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function MemoryRemoval({
  memory,
  rejecting,
  close,
  removed,
}: {
  readonly memory: Memory;
  readonly rejecting: boolean;
  readonly close: () => void;
  readonly removed: () => void;
}) {
  const { organization } = useOrganizationRoute();
  const remove = useSettled(useAtomSet(deleteMemoryAtom(organization), { mode: "promiseExit" }));
  const review = useSettled(useAtomSet(reviewMemoryAtom(organization), { mode: "promiseExit" }));
  const removing = useAtomValue(deleteMemoryAtom(organization)).waiting;
  const reviewing = useAtomValue(reviewMemoryAtom(organization)).waiting;
  const pending = removing || reviewing;
  const [failure, setFailure] = useState<Cause.Cause<HostedError>>();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <DialogContent>
        <DialogTitle>{rejecting ? "Reject this suggestion?" : "Delete this memory?"}</DialogTitle>
        <DialogDescription>
          {rejecting
            ? "The suggestion is deleted and no member sees it. This cannot be undone."
            : "Agents can no longer find it, and its earlier versions are deleted too. This cannot be undone."}
        </DialogDescription>
        <blockquote className="max-h-48 overflow-y-auto border-l-2 pl-3 text-sm break-words whitespace-pre-wrap">
          {memory.content}
        </blockquote>
        {failure && <HostedFailure cause={failure} />}
        <DialogFooter>
          <Button variant="outline" disabled={pending} onClick={close}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            loading={pending}
            onClick={async () => {
              setFailure(undefined);
              const result: Exit.Exit<unknown, HostedError> = rejecting
                ? await review({ memory: memory.id, version: memory.version, decision: "reject" })
                : await remove(memory.id);
              if (Exit.isFailure(result)) setFailure(result.cause);
              else removed();
            }}
          >
            {rejecting ? "Reject suggestion" : "Delete memory"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function MemoryHistory({
  memory,
  close,
}: {
  readonly memory: Memory;
  readonly close: () => void;
}) {
  const { organization } = useOrganizationRoute();
  const atom = memoryVersionsAtom({ organization, memory: memory.id, version: memory.version });
  const result = useAtomValue(atom);
  const retry = useAtomRefresh(atom);
  const found = AsyncResult.value(result);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent>
        <DialogTitle>Versions</DialogTitle>
        <DialogDescription>What this memory said before each change.</DialogDescription>
        {Option.isNone(found) ? (
          AsyncResult.isFailure(result) ? (
            <HostedFailure cause={result.cause} retry={retry} />
          ) : (
            <p role="status" className="text-sm text-muted-foreground">
              Loading versions…
            </p>
          )
        ) : (
          <ol aria-label="Versions" className="grid max-h-96 gap-4 overflow-y-auto">
            {found.value.versions.map((version, index) => (
              <li key={version.version} className="grid gap-1">
                <p className="text-sm break-words whitespace-pre-wrap">{version.content}</p>
                <p className="text-xs text-muted-foreground">
                  {index === 0 ? "Current" : `Version ${version.version}`} ·{" "}
                  {memoryTypeLabel(version.type)} ·{" "}
                  {version.topic === null ? "" : `${topicLabel(version.topic)} · `}
                  {version.source === "agent"
                    ? (version.sourceAgent ?? "An agent")
                    : version.editor?.name || "Dashboard"}{" "}
                  · <LocalTime value={version.createdAt} />
                </p>
              </li>
            ))}
          </ol>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
