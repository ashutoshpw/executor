import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import { retain } from "alchemy/RemovalPolicy";
import { Config, Effect, Layer, Option } from "effect";
import { publishReviewersSetting, releaseEnvironments } from "../../../ci/src/contracts/release.ts";
import { forkDeploymentScope } from "./src/infrastructure/fork-config.ts";
import { stackState } from "./src/infrastructure/state.ts";

const releaseVariables = [
  "EXECUTOR_NPM_PACKAGE",
  "EXECUTOR_HOMEBREW_TAP",
  "EXECUTOR_CONTAINER_IMAGE",
  "EXECUTOR_DESKTOP_APP_ID",
  "EXECUTOR_MAC_SIGNING_TEAM_ID",
  "EXECUTOR_MAC_NOTARIZATION_TEAM_ID",
] as const;

export default Alchemy.Stack(
  "executor-next-releases",
  {
    providers: Layer.mergeAll(GitHub.providers(), Cloudflare.providers()),
    state: stackState,
  },
  Effect.gen(function* () {
    const enabled = yield* Config.Literals(
      ["true", "false"],
      "EXECUTOR_ENABLE_RELEASE_CREDENTIALS",
    ).pipe(Config.withDefault("false" as const));
    const target = yield* Config.String("EXECUTOR_RELEASE_REPOSITORY").pipe(
      Config.withDefault("ashutoshpw/executor"),
    );
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(target))
      return yield* Effect.die(new Error("EXECUTOR_RELEASE_REPOSITORY must name owner/repo."));
    const [owner = "", repository = ""] = target.split("/");
    if (
      ["usefulsoftwareco/executor", "usefulsoftwareco/executor-next"].includes(target.toLowerCase())
    )
      return yield* Effect.die(
        new Error("Fork release credentials cannot target a UsefulSoftwareCo repository."),
      );
    if (enabled !== "true") return { repository: target, configured: false, environments: {} };
    yield* forkDeploymentScope.pipe(Effect.orDie);
    const packageName = yield* Config.NonEmptyString("EXECUTOR_NPM_PACKAGE");
    const tap = yield* Config.NonEmptyString("EXECUTOR_HOMEBREW_TAP");
    const image = yield* Config.NonEmptyString("EXECUTOR_CONTAINER_IMAGE");
    const desktopAppId = yield* Config.NonEmptyString("EXECUTOR_DESKTOP_APP_ID");
    const signingTeamId = yield* Config.NonEmptyString("EXECUTOR_MAC_SIGNING_TEAM_ID");
    const notarizationTeamId = yield* Config.NonEmptyString("EXECUTOR_MAC_NOTARIZATION_TEAM_ID");
    if (["executor", "apps", "@executor-js/apps"].includes(packageName))
      return yield* Effect.die(new Error("EXECUTOR_NPM_PACKAGE must be fork-owned."));
    if (
      !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(tap) ||
      tap.toLowerCase() === "usefulsoftwareco/tap"
    )
      return yield* Effect.die(
        new Error("EXECUTOR_HOMEBREW_TAP must be operator-owned owner/repo."),
      );
    if (
      !/^ghcr\.io\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/u.test(image) ||
      image
        .replace(/^ghcr\.io\//iu, "")
        .toLowerCase()
        .startsWith("usefulsoftwareco/")
    )
      return yield* Effect.die(
        new Error("EXECUTOR_CONTAINER_IMAGE must name an operator-owned image."),
      );
    const labels = desktopAppId.split(".");
    if (
      desktopAppId.toLowerCase() === "com.usefulsoftware.executor.v2" ||
      labels.length < 2 ||
      labels.some((label) => !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/u.test(label))
    )
      return yield* Effect.die(
        new Error(
          "EXECUTOR_DESKTOP_APP_ID must be a confirmed fork-owned reverse-DNS bundle identifier.",
        ),
      );
    if (
      !/^[A-Z0-9]{10}$/u.test(signingTeamId) ||
      !/^[A-Z0-9]{10}$/u.test(notarizationTeamId) ||
      signingTeamId !== notarizationTeamId
    )
      return yield* Effect.die(
        new Error(
          "EXECUTOR_MAC_SIGNING_TEAM_ID and EXECUTOR_MAC_NOTARIZATION_TEAM_ID must be the same confirmed 10-character Apple Team ID.",
        ),
      );

    const branch = yield* Config.NonEmptyString("EXECUTOR_RELEASE_BRANCH").pipe(
      Config.withDefault("v2"),
    );
    const reviewers = yield* Config.String(publishReviewersSetting).pipe(
      Config.option,
      Effect.map((value) =>
        Option.getOrElse(value, () => "")
          .split(",")
          .map((login) => login.trim())
          .filter((login) => login !== ""),
      ),
    );
    const variableValues = yield* Effect.forEach(releaseVariables, (variable) =>
      Config.NonEmptyString(variable).pipe(Effect.map((value) => ({ variable, value }))),
    );
    for (const environment of Object.values(releaseEnvironments)) {
      const secretValues = yield* Effect.forEach(environment.secrets, (secret) =>
        Config.Redacted(secret).pipe(Effect.map((value) => ({ secret, value }))),
      );
      const created = yield* GitHub.Environment(`${environment.name}-environment`, {
        owner,
        repository,
        name: environment.name,
        deploymentBranchPolicy: { customBranchPolicies: [branch] },
        ...(environment.name === releaseEnvironments.publish.name && reviewers.length > 0
          ? { reviewers: { users: reviewers } }
          : {}),
      }).pipe(retain());
      yield* Effect.forEach(secretValues, ({ secret, value }) =>
        GitHub.Secret(`${environment.name}-${secret}`, {
          owner,
          repository,
          environment: created,
          name: secret,
          value,
        }).pipe(retain()),
      );
      yield* Effect.forEach(variableValues, ({ variable, value }) =>
        GitHub.Variable(`${environment.name}-${variable}`, {
          owner,
          repository,
          environment: created,
          name: variable,
          value,
        }).pipe(retain()),
      );
    }
    return {
      repository: target,
      branch,
      configured: true,
      environments: Object.fromEntries(
        Object.values(releaseEnvironments).map((environment) => [
          environment.name,
          environment.secrets,
        ]),
      ),
      variables: releaseVariables,
    };
  }),
);
