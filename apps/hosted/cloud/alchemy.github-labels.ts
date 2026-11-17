/** Repository labels have a separate lifecycle from CI credentials and deployment settings. */
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import { retain } from "alchemy/RemovalPolicy";
import { Config, Effect, Layer } from "effect";
import { forkDeploymentScope } from "./src/infrastructure/fork-config.ts";
import { stackState } from "./src/infrastructure/state.ts";

export default Alchemy.Stack(
  "executor-next-github-labels",
  {
    providers: Layer.mergeAll(GitHub.providers(), Cloudflare.providers()),
    state: stackState,
  },
  Effect.gen(function* () {
    yield* forkDeploymentScope.pipe(Effect.orDie);
    const owner = yield* Config.NonEmptyString("GITHUB_OWNER");
    const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY_NAME");
    if (owner.toLowerCase() !== "ashutoshpw" || repository.toLowerCase() !== "executor")
      return yield* Effect.die(
        new Error("Repository labels may only be managed on ashutoshpw/executor."),
      );
    const deferred = yield* GitHub.Label("DeferredLabel", {
      owner,
      repository,
      name: "deferred",
      color: "d4c5f9",
      description: "Parked for later; not in the current merge queue.",
    }).pipe(retain());

    return { repository: `${owner}/${repository}`, deferred: deferred.name };
  }),
);
