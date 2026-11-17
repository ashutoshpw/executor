/**
 * Fork CI configuration: verified public repository settings and deployment environments.
 * Remote Cloudflare state and production credentials remain disabled until the fork has an
 * explicit operator-owned deployment configuration. See `references/configuration-ledger.md`.
 */
import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import * as GitHub from "alchemy/GitHub";
import { retain } from "alchemy/RemovalPolicy";
import { Config, Effect, Layer, Option, Redacted } from "effect";
import { stackState } from "./src/infrastructure/state.ts";
import { productionSocialCallbackOrigin } from "./src/infrastructure/deploy-settings.ts";
import { BrowserOrigin, browserOriginSetting } from "./src/infrastructure/stage.ts";
import {
  configuredForkProductDomain,
  configuredTelemetryDatasetPrefix,
  forkBillingScope,
  forkDeploymentScope,
} from "./src/infrastructure/fork-config.ts";
import {
  type ExecutorShOwner,
  executorShSetting,
} from "./src/infrastructure/executor-sh-setting.ts";
import { missingV1WorkosKey } from "./src/infrastructure/v1-api-key-settings.ts";
import {
  v1McpForwardSecretName,
  v1SessionHandoffSecretName,
} from "./src/infrastructure/secrets.ts";
import {
  firstPartyGitHubSettings,
  firstPartyGoogleSettings,
  firstPartySlackSettings,
  missingFirstPartyGitHubClient,
  partialFirstPartyGoogleClient,
  partialFirstPartySlackClient,
} from "./src/infrastructure/first-party-oauth-settings.ts";

/**
 * Secrets seeded from the environment. `bun run ci:deploy` resolves the fork-specific 1Password
 * references; the resolved values never reach disk, state, or stack outputs.
 *
 * GitHub Actions rejects secret and variable names that start with `GITHUB_`, so the login
 * client uses the `AUTH_GITHUB_` prefix. Workflows map it back to the variable the cloud
 * stack reads: `GITHUB_CLIENT_ID: ${{ secrets.AUTH_GITHUB_CLIENT_ID }}`.
 */
const productionSecrets = [
  "AUTH_GITHUB_CLIENT_ID",
  "AUTH_GITHUB_CLIENT_SECRET",
  "AUTUMN_SECRET_KEY",
  "AXIOM_TOKEN",
  "BETTER_AUTH_SECRET",
  "CHATGPT_CLIENT_ID",
  "CHATGPT_CLIENT_SECRET",
  "CONTEXT_DEV_API_KEY",
  "EXECUTOR_ENCRYPTION_KEY",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "OAUTH_PROXY_SECRET",
  "PLANETSCALE_API_TOKEN",
  "PLANETSCALE_API_TOKEN_ID",
] as const;

/** A secret from `.env.fork-ci.op`; unset and empty are both absent. */
const nonEmptySecret = (name: string) =>
  Config.Redacted(name).pipe(
    Config.option,
    Effect.map(Option.filter((value) => Redacted.value(value) !== "")),
  );

/** Non-sensitive deployment settings. They are readable in logs and pull requests. */
const productionVariables = [
  "AUTH_EMAIL_DOMAIN",
  "AUTH_EMAIL_PROVISION_SUBDOMAIN",
  "AUTH_TRUSTED_ORIGINS",
  "AUTUMN_SERVER_URL",
  "AXIOM_ORG_ID",
  "BETTER_AUTH_URL",
  "CLOUDFLARE_ZONE_ID",
  "CLOUD_DATABASE_CONNECTION_LIMIT",
  "CLOUD_PLACEMENT_REGION",
  "EXECUTOR_APP_UI_BASE_URL",
  "PLANETSCALE_CLUSTER_SIZE",
  "PLANETSCALE_DATABASE_NAME",
  "PLANETSCALE_ORGANIZATION",
  "PLANETSCALE_REGION",
] as const;

export default Alchemy.Stack(
  "executor-next-ci",
  {
    providers: Layer.mergeAll(GitHub.providers(), Cloudflare.providers()),
    // The `ci` stage shares the account state store with every other deployed stage.
    state: stackState,
  },
  Effect.gen(function* () {
    yield* forkDeploymentScope.pipe(Effect.orDie);
    const owner = yield* Config.NonEmptyString("GITHUB_OWNER");
    const name = yield* Config.NonEmptyString("GITHUB_REPOSITORY_NAME");
    const accountId = yield* Config.NonEmptyString("CLOUDFLARE_ACCOUNT_ID");
    if (owner.toLowerCase() !== "ashutoshpw" || name.toLowerCase() !== "executor")
      return yield* Effect.die(
        new Error(
          "This fork CI stack may only manage the verified public repository ashutoshpw/executor.",
        ),
      );
    const runnerMode = yield* Config.Literals(["blacksmith", "desktop"], "CI_RUNNER_MODE").pipe(
      Config.withDefault("blacksmith" as const),
    );
    const browserOrigin: BrowserOrigin = yield* browserOriginSetting;
    const productDomain = yield* configuredForkProductDomain;
    const executorSh: ExecutorShOwner = yield* executorShSetting;
    if (executorSh !== "v1")
      return yield* Effect.die(
        new Error(
          "This fork does not own executor.sh. Keep CLOUD_EXECUTOR_SH=v1; production route and custom-domain changes are disabled.",
        ),
      );
    const callbackOrigin = yield* productionSocialCallbackOrigin;
    yield* forkBillingScope.pipe(Effect.orDie);
    const posthogEnabled = yield* Config.Boolean("POSTHOG_ENABLED").pipe(Config.withDefault(false));
    const sentryEnabled = yield* Config.Boolean("SENTRY_ENABLED").pipe(Config.withDefault(false));
    const configuredSecrets = [
      ...productionSecrets,
      ...(posthogEnabled ? (["POSTHOG_PERSONAL_API_KEY"] as const) : []),
      ...(sentryEnabled ? (["SENTRY_AUTH_TOKEN"] as const) : []),
    ] as const;
    const secretValues = yield* Effect.forEach(configuredSecrets, (secret) =>
      Config.Redacted(secret).pipe(Effect.map((value) => ({ secret, value }))),
    );
    const variableValues = yield* Effect.forEach(productionVariables, (variable) =>
      Config.NonEmptyString(variable).pipe(Effect.map((value) => ({ variable, value }))),
    );
    const reportingVariables: Array<{ readonly variable: string; readonly value: string }> = [
      { variable: "POSTHOG_ENABLED", value: String(posthogEnabled) },
      { variable: "SENTRY_ENABLED", value: String(sentryEnabled) },
      { variable: "EXECUTOR_FORK_BILLING_SCOPE", value: "ashutoshpw/executor" },
      { variable: "EXECUTOR_FORK_PRODUCT_DOMAIN", value: productDomain },
      { variable: "EXECUTOR_FORK_OAUTH_CALLBACK_ORIGIN", value: callbackOrigin },
      {
        variable: "EXECUTOR_TELEMETRY_DATASET_PREFIX",
        value: yield* configuredTelemetryDatasetPrefix,
      },
    ];
    if (posthogEnabled) {
      for (const variable of [
        "POSTHOG_HOST",
        "POSTHOG_INGEST_HOST",
        "POSTHOG_ORGANIZATION_ID",
      ] as const) {
        const value = yield* Config.NonEmptyString(variable);
        reportingVariables.push({ variable, value });
      }
      reportingVariables.push({
        variable: "POSTHOG_INTERNAL_USER_IDS",
        value: yield* Config.String("POSTHOG_INTERNAL_USER_IDS").pipe(Config.withDefault("")),
      });
    }
    if (sentryEnabled) {
      for (const variable of ["SENTRY_ORG", "SENTRY_TEAM", "SENTRY_URL"] as const) {
        const value = yield* Config.NonEmptyString(variable);
        reportingVariables.push({ variable, value });
      }
    }
    const allVariableValues = [...variableValues, ...reportingVariables];
    const v1Key = yield* nonEmptySecret("V1_WORKOS_API_KEY");
    if (Option.isNone(v1Key)) return yield* Effect.die(new Error(missingV1WorkosKey));
    const credentials = (names: { readonly clientId: string; readonly clientSecret: string }) =>
      Effect.all([nonEmptySecret(names.clientId), nonEmptySecret(names.clientSecret)]);
    const [githubId, githubSecret] = yield* credentials(firstPartyGitHubSettings);
    if (Option.isNone(githubId) || Option.isNone(githubSecret))
      return yield* Effect.die(new Error(missingFirstPartyGitHubClient));
    const [googleId, googleSecret] = yield* credentials(firstPartyGoogleSettings);
    if (Option.isSome(googleId) !== Option.isSome(googleSecret))
      return yield* Effect.die(new Error(partialFirstPartyGoogleClient));
    const [slackId, slackSecret] = yield* credentials(firstPartySlackSettings);
    if (Option.isSome(slackId) !== Option.isSome(slackSecret))
      return yield* Effect.die(new Error(partialFirstPartySlackClient));
    const firstPartySecrets = [
      [firstPartyGitHubSettings.clientId, githubId.value],
      [firstPartyGitHubSettings.clientSecret, githubSecret.value],
      ...(Option.isSome(googleId) && Option.isSome(googleSecret)
        ? ([
            [firstPartyGoogleSettings.clientId, googleId.value],
            [firstPartyGoogleSettings.clientSecret, googleSecret.value],
          ] as const)
        : []),
      ...(Option.isSome(slackId) && Option.isSome(slackSecret)
        ? ([
            [firstPartySlackSettings.clientId, slackId.value],
            [firstPartySlackSettings.clientSecret, slackSecret.value],
          ] as const)
        : []),
    ] as const;
    const v1Forward = yield* nonEmptySecret(v1McpForwardSecretName);
    const v1Handoff = yield* nonEmptySecret(v1SessionHandoffSecretName);
    // Live GitHub verification found this repository public, on v2, with Issues disabled.
    // Keep those observed values if this resource is explicitly applied.
    const repository = yield* GitHub.Repository("Repository", {
      owner,
      name,
      description: "Executor SDK, app framework, and local product",
      visibility: "public",
      defaultBranch: "v2",
      hasIssues: false,
      // Squash is the only merge strategy: one commit per pull request on v2.
      allowSquashMerge: true,
      allowMergeCommit: false,
      allowRebaseMerge: false,
      allowAutoMerge: false,
      deleteBranchOnMerge: true,
    }).pipe(retain());

    const target = { owner, repository: name };

    /**
     * The `production` and `release` environments exist but are not Alchemy resources. Alchemy's
     * Environment provider always sends protection-rule fields, and GitHub rejects those for a
     * private repository on the Free plan. Create each once with a bare upsert, which the plan
     * accepts: `gh api -X PUT repos/<owner>/<name>/environments/production`. Secrets and
     * variables scope to the environment by name.
     */
    const production = "production";

    /**
     * The CI deployment token. Cloudflare returns its value once, on creation, so Alchemy is
     * the only place that can copy it into the GitHub secret. Cloudflare's API names the
     * "Edit" permission groups "Write". Zone permissions on an account-owned token nest
     * under the account resource.
     */
    const deployToken = yield* Cloudflare.ApiToken.AccountApiToken("DeployToken", {
      name: `executor-next-ci-${name}`,
      accountId,
      policies: [
        {
          effect: "allow",
          permissionGroups: [
            "Workers Scripts Write",
            // Request timing provisions a private native trace export destination.
            "Workers Observability Write",
            "Workers R2 Storage Write",
            "Hyperdrive Write",
            "Account Settings Read",
            // The shared state store keeps its bearer token in the account Secrets Store.
            "Secrets Store Write",
            // Hyperdrive's PlanetScale CA certificate is an account-level certificate upload.
            "Account: SSL and Certificates Write",
          ],
          resources: { [`com.cloudflare.api.account.${accountId}`]: "*" },
        },
        {
          effect: "allow",
          permissionGroups: ["SSL and Certificates Write", "Workers Routes Write"],
          // Every zone in the explicitly operator-owned Cloudflare account. The deployment
          // scope guard above must be configured before this token can be created.
          resources: {
            [`com.cloudflare.api.account.${accountId}`]: {
              "com.cloudflare.api.account.zone.*": "*",
            },
          },
        },
      ],
    }).pipe(retain());

    // Repository scope: pull request workflows deploy test stages with the same credential.
    yield* GitHub.Secret("CloudflareApiToken", {
      ...target,
      name: "CLOUDFLARE_API_TOKEN",
      value: deployToken.value,
    }).pipe(retain());
    yield* GitHub.Variable("CloudflareAccountId", {
      ...target,
      name: "CLOUDFLARE_ACCOUNT_ID",
      value: accountId,
    }).pipe(retain());

    // Secretless PR and main checks can run on the trusted desktop runner when requested.
    // Deployment, staging and release workflows intentionally keep their own Blacksmith
    // capacity because they hold credentials or require an OS-specific runner matrix.
    yield* GitHub.Variable("CiRunnerMode", {
      ...target,
      name: "CI_RUNNER_MODE",
      value: runnerMode,
    }).pipe(retain());

    yield* Effect.forEach(secretValues, ({ secret, value }) =>
      GitHub.Secret(`production-${secret}`, {
        ...target,
        name: secret,
        value,
        environment: production,
      }).pipe(retain()),
    );

    yield* Effect.forEach(allVariableValues, ({ variable, value }) =>
      GitHub.Variable(`production-${variable}`, {
        ...target,
        name: variable,
        value,
        environment: production,
      }).pipe(retain()),
    );

    /**
     * Where production's social sign-ins return, supplied as an operator-owned HTTPS origin and
     * checked before any GitHub or Cloudflare resource is declared.
     */
    yield* GitHub.Variable("production-OAUTH_PROXY_PRODUCTION_URL", {
      ...target,
      name: "OAUTH_PROXY_PRODUCTION_URL",
      value: callbackOrigin,
      environment: production,
    }).pipe(retain());

    /**
     * Which configured fork host serves the dashboard and sign-in. The role hosts are derived from
     * the operator-owned product domain; unset selects the `app` host.
     */
    yield* GitHub.Variable("production-CLOUD_BROWSER_ORIGIN", {
      ...target,
      name: "CLOUD_BROWSER_ORIGIN",
      value: browserOrigin,
      environment: production,
    }).pipe(retain());

    /**
     * The upstream-only executor.sh switch stays at `v1`; the preflight rejects route or custom
     * domain ownership for this fork.
     */
    yield* GitHub.Variable("production-CLOUD_EXECUTOR_SH", {
      ...target,
      name: "CLOUD_EXECUTOR_SH",
      value: executorSh,
      environment: production,
    }).pipe(retain());

    /**
     * The WorkOS API key used only for compatibility with existing v1 API keys. Production
     * configuration requires the operator to supply a key from an account they own.
     */
    yield* GitHub.Secret("production-V1_WORKOS_API_KEY", {
      ...target,
      name: "V1_WORKOS_API_KEY",
      value: v1Key.value,
      environment: production,
    }).pipe(retain());

    /**
     * The operator's OAuth client credentials (`first-party-oauth-settings.ts`). The fork's
     * callback origin must be registered with its GitHub client. Google and Slack are each enabled
     * only when both configured values are present.
     */
    yield* Effect.forEach(firstPartySecrets, ([secret, value]) =>
      GitHub.Secret(`production-${secret}`, {
        ...target,
        name: secret,
        value,
        environment: production,
      }).pipe(retain()),
    );

    /**
     * The secret v1 signs the MCP requests it forwards with (`v1-mcp-forward.ts`), the same value
     * as v1's `V2_MCP_FORWARD_SECRET`. Without it production accepts no forwarded request, which v1
     * answers as unavailable for a moved workspace.
     */
    if (Option.isSome(v1Forward))
      yield* GitHub.Secret(`production-${v1McpForwardSecretName}`, {
        ...target,
        name: v1McpForwardSecretName,
        value: v1Forward.value,
        environment: production,
      }).pipe(retain());

    /**
     * The secret v1 signs session handoffs with (`v1-session-handoff.ts`), the same value as v1's
     * `V2_SESSION_HANDOFF_SECRET`. Without it a member v1 sends to a moved workspace signs in to v2.
     */
    if (Option.isSome(v1Handoff))
      yield* GitHub.Secret(`production-${v1SessionHandoffSecretName}`, {
        ...target,
        name: v1SessionHandoffSecretName,
        value: v1Handoff.value,
        environment: production,
      }).pipe(retain());

    return {
      repository: `${owner}/${name}`,
      repositoryId: repository.repoId,
      environments: [production],
      deployTokenId: deployToken.tokenId,
    };
  }),
);
