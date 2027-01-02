import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react";
import type { MemorySettings } from "@executor-js/hosted-server/memories";
import { Button } from "@executor-js/ui/components/button";
import { Card, CardContent, CardFooter } from "@executor-js/ui/components/card";
import { Checkbox } from "@executor-js/ui/components/checkbox";
import { useSettled } from "@executor-js/ui/hooks/settle";
import { Exit, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import { useId, useState } from "react";
import { appError } from "../../contracts/errors.ts";
import { memorySettingsAtom, saveMemorySettingsAtom } from "../../contracts/memories.ts";
import { HostedFailure } from "./dashboard-bindings.tsx";
import {
  MemoryHeading,
  MemorySettingsPending,
  organizationSettingClass,
} from "./organization-settings-pending.tsx";
import { useOrganization } from "./organization.tsx";

export function OrganizationMemorySettings({ disabled }: { readonly disabled: boolean }) {
  const { organization, role } = useOrganization();
  if (role !== "owner" && role !== "admin") return null;
  return <AdminMemorySettings key={organization} disabled={disabled} />;
}

function AdminMemorySettings({ disabled }: { readonly disabled: boolean }) {
  const { organization } = useOrganization();
  const result = useAtomValue(memorySettingsAtom(organization));
  const retry = useAtomRefresh(memorySettingsAtom(organization));
  const [saved, setSaved] = useState(false);
  const settings = AsyncResult.value(result);
  if (Option.isNone(settings))
    return AsyncResult.isFailure(result) ? (
      <Card className={organizationSettingClass}>
        <MemoryHeading />
        <CardContent>
          <HostedFailure cause={result.cause} retry={retry} />
        </CardContent>
      </Card>
    ) : (
      <MemorySettingsPending />
    );
  return (
    <MemorySettingsForm
      key={String(settings.value.organizationMemory)}
      settings={settings.value}
      disabled={disabled}
      saved={saved}
      setSaved={setSaved}
    />
  );
}

function MemorySettingsForm({
  settings,
  disabled,
  saved,
  setSaved,
}: {
  readonly settings: MemorySettings;
  readonly disabled: boolean;
  readonly saved: boolean;
  readonly setSaved: (saved: boolean) => void;
}) {
  const { organization } = useOrganization();
  const save = useSettled(
    useAtomSet(saveMemorySettingsAtom(organization), { mode: "promiseExit" }),
  );
  const saving = useAtomValue(saveMemorySettingsAtom(organization)).waiting;
  const id = useId();
  const [on, setOn] = useState(settings.organizationMemory);
  const [error, setError] = useState<string>();
  const changed = on !== settings.organizationMemory;
  return (
    <Card asChild className={organizationSettingClass}>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          if (disabled || !changed) return;
          setError(undefined);
          setSaved(false);
          const result = await save({ organizationMemory: on });
          if (Exit.isFailure(result)) setError(appError(result.cause));
          else setSaved(true);
        }}
      >
        <MemoryHeading />
        <CardContent>
          <div className="flex w-[min(100%,_520px)] items-start gap-2.5">
            <Checkbox
              id={`${id}-on`}
              checked={on}
              disabled={disabled}
              aria-describedby={`${id}-hint`}
              onCheckedChange={(next) => {
                setOn(next === true);
                setSaved(false);
                setError(undefined);
              }}
            />
            <div className="grid gap-0.5">
              <label htmlFor={`${id}-on`} className="text-[13px] font-medium">
                Organization memory
              </label>
              <p id={`${id}-hint`} className="text-[12px] text-muted-foreground">
                Off by default. What members and agents save waits for an owner or admin to approve
                it. Turning this off hides organization memories and keeps them.
              </p>
            </div>
          </div>
          {error && (
            <p role="alert" className="auth-error mt-3 text-destructive text-[13px]">
              {error}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <p>Personal memories and agent notes stay private to each member.</p>
          <div className="organization-setting-action flex items-center gap-2.5 text-[12px] [&_>_button]:h-7.5 [&_>_button]:py-0 [&_>_button]:px-[12px] [&_>_button]:text-[12px] [&_>_button]:bg-transparent [&_>_button]:shadow-none max-[640px]:[&_>_button]:min-h-10">
            {saved && <span role="status">Saved</span>}
            <Button variant="outline" loading={saving} disabled={disabled || !changed}>
              Save
            </Button>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
