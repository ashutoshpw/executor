import * as Alchemy from "alchemy";
import { Effect, Layer } from "effect";
import { stackState } from "./src/infrastructure/state.ts";
import { agentMailStack } from "./src/contracts/agent-mail.ts";

export default Alchemy.Stack(
  agentMailStack,
  { providers: Layer.empty, state: stackState },
  Effect.die(
    new Error(
      "Agent mail is disabled for this fork until an operator-owned email zone and Worker allowlist are configured.",
    ),
  ),
);
