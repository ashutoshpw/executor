export const firstPartyGitHubSettings = {
  clientId: "EXECUTOR_OAUTH_GITHUB_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_GITHUB_CLIENT_SECRET",
} as const;

export const firstPartyGoogleSettings = {
  clientId: "EXECUTOR_OAUTH_GOOGLE_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_GOOGLE_CLIENT_SECRET",
} as const;

export const firstPartySlackSettings = {
  clientId: "EXECUTOR_OAUTH_SLACK_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_SLACK_CLIENT_SECRET",
} as const;

export const firstPartyGitHubItem = "Executor.sh GitHub App";

export const missingFirstPartyGitHubClient =
  `${firstPartyGitHubSettings.clientId} and ${firstPartyGitHubSettings.clientSecret} are required ` +
  "on the production stage (v2). Configure a fork-owned GitHub App registered to the operator-owned " +
  "callback origin, then provide its ID and secret in .env.fork-ci.op before running `bun run ci:deploy`.";

export const partialFirstPartyGoogleClient =
  `Set ${firstPartyGoogleSettings.clientId} and ${firstPartyGoogleSettings.clientSecret} together ` +
  "in .env.fork-ci.op using a fork-owned Google OAuth client, or set neither.";

export const partialFirstPartySlackClient =
  `Set ${firstPartySlackSettings.clientId} and ${firstPartySlackSettings.clientSecret} together ` +
  "in .env.fork-ci.op using a fork-owned Slack OAuth client, or set neither.";
