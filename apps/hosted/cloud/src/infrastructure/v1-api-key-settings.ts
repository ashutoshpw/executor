import { Config, Effect, Option, Redacted } from "effect";
import type { V1WorkOSKeys } from "../implementation/v1-captured-api-keys.ts";
import { cloudEmulators } from "./emulators.ts";

export const v1WorkosKeyReference = "op://Agents/svyzpaqa3tfi27ckajfyjwp66a/credential";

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
  const key = (yield* Config.Redacted("V1_WORKOS_API_KEY").pipe(Config.option)).pipe(
    Option.filter((value) => Redacted.value(value) !== ""),
  );
  return Option.map(key, (value): V1WorkOSKeys => ({
    baseUrl: "https://api.workos.com",
    key: value,
  }));
});
