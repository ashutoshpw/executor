/** Disable the Cloudflare beacon only for explicitly configured fork-owned zones. */
import * as Alchemy from "alchemy";
import { adopt } from "alchemy/AdoptPolicy";
import * as Cloudflare from "alchemy/Cloudflare";
import { retain } from "alchemy/RemovalPolicy";
import { Stage } from "alchemy/Stage";
import { Config, Effect } from "effect";
import { forkDeploymentScope, isUpstreamExecutorDomain } from "./src/infrastructure/fork-config.ts";
import { stackState } from "./src/infrastructure/state.ts";

export default Alchemy.Stack(
  "executor-web-analytics",
  { providers: Cloudflare.providers(), state: stackState },
  Effect.gen(function* () {
    yield* forkDeploymentScope.pipe(Effect.orDie);
    if ((yield* Stage) !== "shared") return yield* Effect.die(new Error("Use the shared stage."));
    const configured = yield* Config.NonEmptyString("EXECUTOR_FORK_WEB_ANALYTICS_ZONES");
    const zones = configured.split(",").map((name) => name.trim());
    if (
      zones.length === 0 ||
      zones.some(
        (name) =>
          name === "" ||
          !/^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/u.test(name) ||
          name.endsWith(".invalid") ||
          isUpstreamExecutorDomain(name),
      )
    )
      return yield* Effect.die(
        new Error(
          "EXECUTOR_FORK_WEB_ANALYTICS_ZONES must be a comma-separated list of operator-owned zones, not upstream Executor domains or .invalid placeholders.",
        ),
      );
    const { accountId } = yield* yield* Cloudflare.CloudflareEnvironment;
    for (const [index, name] of zones.entries()) {
      // A concrete zone ID lets the plan find and adopt the site Cloudflare created.
      const zone = yield* Cloudflare.Zone.findZoneByName({ accountId, name }).pipe(Effect.orDie);
      if (!zone) return yield* Effect.die(new Error(`Cloudflare zone ${name} is missing`));
      // `enabled: false` is the switch that stops edge injection; `autoInstall` alone does not.
      yield* Cloudflare.Rum.Site(`ForkZone${index + 1}WebAnalytics`, {
        zoneTag: zone.id,
        autoInstall: false,
        enabled: false,
      }).pipe(adopt(), retain());
    }
  }),
);
