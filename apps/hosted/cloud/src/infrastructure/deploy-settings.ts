import { Config, Effect, Option, Schema } from "effect";
import { isOperatorOwnedDomain } from "./fork-config.ts";
import { productionStage, stageName, testStagePrefix } from "./stage.ts";

const callbackOriginSetting = "EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN";

const operatorCallbackOrigin = (value: string) => {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return Effect.die(new Error(`${callbackOriginSetting} must be an HTTPS origin.`));
  }
  return url.protocol === "https:" && url.origin === value && isOperatorOwnedDomain(url.hostname)
    ? Effect.succeed(value)
    : Effect.die(
        new Error(
          `${callbackOriginSetting} must be an operator-owned HTTPS origin, not an upstream Executor domain.`,
        ),
      );
};

/** The fork's social sign-in callback origin. Required where it is read. */
export const productionSocialCallbackOrigin = Config.String(callbackOriginSetting).pipe(
  Effect.flatMap(operatorCallbackOrigin),
);

/** The same origin when the operator configured one; test stages may run without it. */
export const configuredSocialCallbackOrigin = Config.String(callbackOriginSetting).pipe(
  Config.option,
  Effect.flatMap(
    Option.match({
      onNone: () => Effect.succeed(Option.none<string>()),
      onSome: (value) => operatorCallbackOrigin(value).pipe(Effect.map(Option.some)),
    }),
  ),
);

export class DeploySettingRejected extends Schema.TaggedError<DeploySettingRejected>()(
  "DeploySettingRejected",
  { message: Schema.String },
) {}

/**
 * `OAUTH_PROXY_PRODUCTION_URL` has one right value, the fork's
 * `EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN`, where production's social sign-ins return.
 *
 * Production refuses any other value at startup, because it would proxy its own sign-ins to
 * itself. A test stage sends its Google and GitHub sign-ins through the same address; with any
 * other one the sign-in ends on production's sign-in page and never reaches the stage.
 * `test-stage` passes the value itself when it is configured; a stage deployed another way may
 * leave it unset.
 */
export const oauthProxyUrlCheck = Effect.gen(function* () {
  const stage = Option.getOrUndefined(yield* stageName);
  const configured = yield* Config.String("OAUTH_PROXY_PRODUCTION_URL").pipe(Config.option);
  const value = Option.getOrElse(configured, () => "");
  if (stage === productionStage) {
    const expected = yield* productionSocialCallbackOrigin;
    if (value === expected) return;
    return yield* new DeploySettingRejected({
      message:
        `OAUTH_PROXY_PRODUCTION_URL is ${value === "" ? "unset" : `"${value}"`}; production needs ` +
        `"${expected}", the configured fork OAuth callback origin. Apply ` +
        "apps/hosted/cloud/alchemy.github.ts, which sets the production GitHub variable, then " +
        "deploy again. Nothing was deployed.",
    });
  }
  if (stage?.startsWith(testStagePrefix) === true && value !== "") {
    const expected = yield* configuredSocialCallbackOrigin;
    if (Option.isSome(expected) && value === expected.value) return;
    return yield* new DeploySettingRejected({
      message: Option.isSome(expected)
        ? `OAUTH_PROXY_PRODUCTION_URL is "${value}"; a test stage's Google and GitHub sign-ins ` +
          `return through production at "${expected.value}", and with any other ` +
          "address they end on production instead of the stage. Set it to that address, or deploy " +
          "with bun run hosted:cloud:test-stage, which sets it. Nothing was deployed."
        : `OAUTH_PROXY_PRODUCTION_URL is "${value}", but ${callbackOriginSetting} is unset; a test ` +
          "stage may only proxy sign-ins through the configured fork OAuth callback origin. Set " +
          `${callbackOriginSetting} or leave OAUTH_PROXY_PRODUCTION_URL unset. Nothing was deployed.`,
    });
  }
});
