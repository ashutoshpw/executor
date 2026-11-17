/** Refuse telemetry writes unless the caller explicitly scopes them to the repository being read. */
export const requireDeployEventsWriteScope = (repository: string): void => {
  if (process.env.EXECUTOR_FORK_DEPLOYMENT_SCOPE?.trim() !== repository)
    throw new Error(
      `Refusing to write deploy events for ${repository}. Set EXECUTOR_FORK_DEPLOYMENT_SCOPE=${repository} only after confirming the fork-owned Axiom destination and token. Use --dry-run to inspect events without sending them.`,
    );
};
