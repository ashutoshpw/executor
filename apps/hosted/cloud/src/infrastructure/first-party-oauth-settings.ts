/**
 * Credentials for operator-owned OAuth clients (`notes/oauth.md`, "First-party clients"), shared
 * by the configuration stack and the hosted deployment. Production requires the fork's GitHub
 * client; Google and Slack are enabled only when their own client pairs are configured.
 */

/** The fork-owned GitHub OAuth client used as the production `github` client. */
export const firstPartyGitHubSettings = {
  clientId: "EXECUTOR_OAUTH_GITHUB_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_GITHUB_CLIENT_SECRET",
} as const;

/** Executor for Google: the `google` client, offered once both are set. */
export const firstPartyGoogleSettings = {
  clientId: "EXECUTOR_OAUTH_GOOGLE_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_GOOGLE_CLIENT_SECRET",
} as const;

/** Executor for Slack: the `slack` client, which renews and reconnects its accounts once both are set. */
export const firstPartySlackSettings = {
  clientId: "EXECUTOR_OAUTH_SLACK_CLIENT_ID",
  clientSecret: "EXECUTOR_OAUTH_SLACK_CLIENT_SECRET",
} as const;

/** What to set when production lacks the GitHub App's credentials. */
export const missingFirstPartyGitHubClient =
  `${firstPartyGitHubSettings.clientId} and ${firstPartyGitHubSettings.clientSecret} are required ` +
  "on the production stage (v2). Configure a fork-owned GitHub App registered to the operator-owned " +
  "callback origin, then provide its ID and secret in .env.fork-ci.op before running `bun run ci:deploy`.";

/** What to set when only one of the Google client's credentials is configured. */
export const partialFirstPartyGoogleClient =
  `Set ${firstPartyGoogleSettings.clientId} and ${firstPartyGoogleSettings.clientSecret} together ` +
  "in .env.fork-ci.op using a fork-owned Google OAuth client, or set neither.";

/** What to set when only one of the Slack client's credentials is configured. */
export const partialFirstPartySlackClient =
  `Set ${firstPartySlackSettings.clientId} and ${firstPartySlackSettings.clientSecret} together ` +
  "in .env.fork-ci.op using a fork-owned Slack OAuth client, or set neither.";
