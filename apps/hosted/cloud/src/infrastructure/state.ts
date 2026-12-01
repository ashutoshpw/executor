import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect, Layer, Option } from "effect";
import { AlchemyContext } from "alchemy/AlchemyContext";
import { configuredTestStageDomain, forkDeploymentScope } from "./fork-config.ts";
import { stageName } from "./stage.ts";

export const localStages = new Set(["development"]);

export const stackState = Layer.unwrap(
  Effect.gen(function* () {
    const name = yield* stageName.pipe(Effect.orDie);
    const context = yield* AlchemyContext;
    const remote =
      !context.dev &&
      Option.isSome(name) &&
      !localStages.has(name.value) &&
      !name.value.startsWith("e2e-");
    if (!remote) return Alchemy.localState();
    yield* forkDeploymentScope.pipe(Effect.orDie);
    if (Option.isSome(name) && name.value.startsWith("test-"))
      yield* configuredTestStageDomain.pipe(Effect.orDie);
    return Cloudflare.state();
  }),
);
