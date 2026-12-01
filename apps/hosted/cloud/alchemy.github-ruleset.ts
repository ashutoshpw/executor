import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import { retain } from "alchemy/RemovalPolicy";
import { Config, Effect, Layer } from "effect";
import { forkDeploymentScope } from "./src/infrastructure/fork-config.ts";
import { stackState } from "./src/infrastructure/state.ts";

const requiredStatusChecks = ["checks / check", "checks / e2e"] as const;

const gitHubActionsAppId = 15368;

const github = GitHub.providers();

export default Alchemy.Stack(
  "executor-next-github-ruleset",
  {
    providers: Layer.mergeAll(github, Cloudflare.providers()),
    state: stackState,
  },
  Effect.gen(function* () {
    yield* forkDeploymentScope.pipe(Effect.orDie);
    const owner = yield* Config.NonEmptyString("GITHUB_OWNER");
    const repository = yield* Config.NonEmptyString("GITHUB_REPOSITORY_NAME");
    if (owner.toLowerCase() !== "ashutoshpw" || repository.toLowerCase() !== "executor")
      return yield* Effect.die(
        new Error(
          "This ruleset stack may only manage the verified public repository ashutoshpw/executor.",
        ),
      );
    const branch = yield* Config.NonEmptyString("EXECUTOR_GITHUB_RULESET_BRANCH").pipe(
      Config.withDefault("v2"),
    );
    const enabled = yield* Config.Literals(
      ["true", "false"],
      "EXECUTOR_MANAGE_GITHUB_RULESET",
    ).pipe(Config.withDefault("false" as const));
    if (enabled !== "true")
      return {
        repository: `${owner}/${repository}`,
        branch,
        configured: false,
        requiredStatusChecks,
      };

    const enforcement = yield* Config.Literals(
      ["evaluate", "active", "disabled"],
      "CI_RULESET_ENFORCEMENT",
    ).pipe(Config.withDefault("active" as const));

    const ruleset = yield* GitHub.Ruleset("DefaultBranch", {
      owner,
      repository,
      name: branch,
      enforcement,
      target: "branch",
      conditions: { include: [`refs/heads/${branch}`] },
      rules: {
        deletion: true,
        nonFastForward: true,
        requiredStatusChecks: {
          checks: requiredStatusChecks.map((context) => ({
            context,
            integrationId: gitHubActionsAppId,
          })),
          strictRequiredStatusChecksPolicy: false,
        },
        pullRequest: { requiredApprovingReviewCount: 0 },
      },
    }).pipe(retain());

    return {
      repository: `${owner}/${repository}`,
      branch,
      rulesetId: ruleset.rulesetId,
      enforcement,
      requiredStatusChecks,
      configured: true,
    };
  }),
);
