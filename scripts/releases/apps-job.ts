import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect } from "effect";

NodeRuntime.runMain(
  Effect.fail(
    new Error(
      "Hosted deployment is not configured for this fork. The framework is served from this source checkout; no apps publication job was queried.",
    ),
  ).pipe(Effect.provide(NodeServices.layer)),
);
