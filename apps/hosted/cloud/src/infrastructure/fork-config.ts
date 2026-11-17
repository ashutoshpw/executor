import { Config, Effect } from "effect";
import { isLoopbackHostname } from "@executor-js/utils/url-policy";

const upstreamDomains = [
  "executor.sh",
  "executor.community",
  "executor.engineering",
  "executor.website",
  "executor.app",
] as const;

export const isUpstreamExecutorDomain = (domain: string): boolean => {
  const normalized = domain.toLowerCase();
  return upstreamDomains.some(
    (upstream) => normalized === upstream || normalized.endsWith(`.${upstream}`),
  );
};

/** A normalized, public DNS domain the operator explicitly says the fork owns. */
export const isOperatorOwnedDomain = (domain: string): boolean => {
  const labels = domain.split(".");
  return (
    domain === domain.toLowerCase() &&
    domain.length <= 253 &&
    labels.length >= 2 &&
    labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) &&
    !domain.endsWith(".invalid") &&
    !isUpstreamExecutorDomain(domain)
  );
};

/** A domain the fork operator must own before a resource is allowed to use it. */
export const configuredOwnedDomain = (name: string) =>
  Config.NonEmptyString(name).pipe(
    Effect.flatMap((domain) => {
      return isOperatorOwnedDomain(domain)
        ? Effect.succeed(domain)
        : Effect.die(
            new Error(
              `${name} must be a configured operator-owned DNS domain, not an upstream Executor domain or .invalid placeholder.`,
            ),
          );
    }),
  );

/** Product zone selected by the fork operator for the hosted deployment. */
export const configuredForkProductDomain = configuredOwnedDomain("EXECUTOR_FORK_PRODUCT_DOMAIN");
/** PR preview hosts need a separate, explicitly operator-owned zone. */
export const configuredPrPreviewDomain = configuredOwnedDomain("EXECUTOR_PR_PREVIEW_DOMAIN");

/** Axiom dataset names must use an explicit fork prefix, never the upstream executor-next namespace. */
export const isForkTelemetryDatasetPrefix = (prefix: string): boolean =>
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(prefix) && !prefix.startsWith("executor-next");

export const configuredTelemetryDatasetPrefix = Config.NonEmptyString(
  "EXECUTOR_TELEMETRY_DATASET_PREFIX",
).pipe(
  Effect.flatMap((prefix) =>
    isForkTelemetryDatasetPrefix(prefix)
      ? Effect.succeed(prefix)
      : Effect.die(
          new Error(
            "EXECUTOR_TELEMETRY_DATASET_PREFIX must be an explicitly configured fork-owned Axiom prefix, not the upstream executor-next namespace.",
          ),
        ),
  ),
);

export const isLocalTestEndpoint = (value: string): boolean => {
  try {
    const url = new URL(value);
    return url.protocol === "http:" && url.origin === value && isLoopbackHostname(url.hostname);
  } catch {
    return false;
  }
};

export const forkDeploymentScope = Config.String("EXECUTOR_FORK_DEPLOYMENT_SCOPE").pipe(
  Effect.flatMap((scope) =>
    scope === "ashutoshpw/executor"
      ? Effect.void
      : Effect.die(
          new Error(
            "Remote fork infrastructure is disabled. Set EXECUTOR_FORK_DEPLOYMENT_SCOPE=ashutoshpw/executor only after configuring operator-owned accounts, state, domains and provider identities.",
          ),
        ),
  ),
);

/** Explicit operator acknowledgement that the Autumn account is configured for this fork. */
export const forkBillingScope = Config.String("EXECUTOR_FORK_BILLING_SCOPE").pipe(
  Effect.flatMap((scope) =>
    scope === "ashutoshpw/executor"
      ? Effect.void
      : Effect.die(
          new Error(
            "Fork billing is disabled. Set EXECUTOR_FORK_BILLING_SCOPE=ashutoshpw/executor only after configuring a fork-owned Autumn account and key.",
          ),
        ),
  ),
);

export const configuredTestStageDomain = configuredOwnedDomain("TEST_STAGE_DOMAIN");
