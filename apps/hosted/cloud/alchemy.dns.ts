import * as Alchemy from "alchemy";
import * as Cloudflare from "alchemy/Cloudflare";
import { Effect } from "effect";
import { stackState } from "./src/infrastructure/state.ts";

export default Alchemy.Stack(
  "ashutoshpw-executor-dns",
  { providers: Cloudflare.providers(), state: stackState },
  Effect.die(
    new Error(
      "Fork DNS is not configured. Replace the upstream zone and every record with operator-owned DNS inputs before enabling this stack.",
    ),
  ),
);
