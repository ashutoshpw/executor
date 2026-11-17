/**
 * Where Cloud checks Executor v1's WorkOS API keys (`implementation/v1-captured-api-keys.ts`):
 * the WorkOS emulator where the deployment has emulators, else v1's WorkOS with
 * `V1_WORKOS_API_KEY`. Without either, unknown keys are refused as before. Removed with that key
 * once validated traffic is gone (`notes/v1-shutdown.md`).
 */
import { Config, Effect, Option, Redacted } from "effect";
import type { V1WorkOSKeys } from "../implementation/v1-captured-api-keys.ts";
import { cloudEmulators } from "./emulators.ts";

/** What to set when production has no v1 WorkOS key, which the WorkOS API key check reads. */
export const missingV1WorkosKey =
  "V1_WORKOS_API_KEY is required to enable production compatibility with existing v1 WorkOS API keys. " +
  "Set it from a WorkOS account the operator owns in .env.fork-ci.op, then run `bun run ci:deploy` " +
  "to store it in the fork's GitHub production environment. This fork has no tracked deployment workflow.";

export const cloudV1WorkOSKeys = Effect.gen(function* () {
  const emulators = yield* cloudEmulators;
  if (Option.isSome(emulators)) {
    const workos = Redacted.value(emulators.value).workos;
    return Option.some<V1WorkOSKeys>({
      baseUrl: workos.baseUrl,
      key: Redacted.make(workos.token),
    });
  }
  // GitHub Actions passes an unset secret as an empty string, so empty means unset.
  const key = (yield* Config.Redacted("V1_WORKOS_API_KEY").pipe(Config.option)).pipe(
    Option.filter((value) => Redacted.value(value) !== ""),
  );
  return Option.map(key, (value): V1WorkOSKeys => ({
    baseUrl: "https://api.workos.com",
    key: value,
  }));
});
