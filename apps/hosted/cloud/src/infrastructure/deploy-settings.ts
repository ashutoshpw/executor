/**
 * Deploy settings checked before anything deploys. A setting the running Worker would refuse at
 * startup fails here instead, with the variable, its value and the value it needs, so a stale
 * GitHub variable stops the deploy rather than the product.
 */
import { Config, Effect, Option, Schema } from "effect";
import { isOperatorOwnedDomain } from "./fork-config.ts";
import { productionStage, stageName } from "./stage.ts";

/** A fork-owned OAuth callback origin must be supplied before production GitHub settings change. */
export const productionSocialCallbackOrigin = Config.String(
  "EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN",
).pipe(
  Effect.flatMap((value) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return Effect.die(new Error("EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN must be an HTTPS origin."));
    }
    return url.protocol === "https:" && url.origin === value && isOperatorOwnedDomain(url.hostname)
      ? Effect.succeed(value)
      : Effect.die(
          new Error(
            "EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN must be an operator-owned HTTPS origin, not an upstream Executor domain.",
          ),
        );
  }),
);

export class DeploySettingRejected extends Schema.TaggedError<DeploySettingRejected>()(
  "DeploySettingRejected",
  { message: Schema.String },
) {}

/**
 * Production's `OAUTH_PROXY_PRODUCTION_URL` must be `https://executor.sh`. Before the move to
 * `app.executor.sh` it named `https://v2.executor.sh`; the Worker refuses that value at startup,
 * because production would proxy its own sign-ins to itself.
 */
export const productionOAuthProxyCheck = Effect.gen(function* () {
  if (Option.getOrUndefined(yield* stageName) !== productionStage) return;
  const expected = yield* productionSocialCallbackOrigin;
  const configured = yield* Config.String("OAUTH_PROXY_PRODUCTION_URL").pipe(Config.option);
  const value = Option.getOrElse(configured, () => "");
  if (value === expected) return;
  return yield* new DeploySettingRejected({
    message:
      `OAUTH_PROXY_PRODUCTION_URL is ${value === "" ? "unset" : `"${value}"`}; production needs ` +
      `"${expected}", the configured fork OAuth callback origin. Apply ` +
      "apps/hosted/cloud/alchemy.github.ts, which sets the production GitHub variable, then " +
      "deploy again. Nothing was deployed.",
  });
});
