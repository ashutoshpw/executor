import type { Feature } from "../../contracts/feature.ts";
import { cli, reach } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "sign-in.fork-apps-login",
  title: "Sign in for app commands",
  summary: "Sign the CLI in to a hosted Executor for app commands with executor apps login.",
  reaches: [
    reach(
      "cli",
      ["Run executor apps login", "Open the printed link and enter the code"],
      [cli("executor apps login")],
    ),
  ],
  behaviors: [
    {
      id: "code-approved-in-browser",
      outcome: "works",
      observed:
        "executor apps login prints a link and a code, waits until the code is approved in a browser, and says which host and organization it connected to.",
      proof:
        "Later executor apps commands use that host and organization without --host or --organization.",
    },
    {
      id: "invalid-host",
      outcome: "refuses",
      observed:
        "A host that is not an Executor origin is refused before any link or code is printed.",
      proof: "The CLI is not signed in to that host.",
    },
  ],
};
