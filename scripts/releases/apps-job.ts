/**
 * A hosted deploy cannot wait for an upstream `apps` publication job. This fork serves the app
 * framework from its source checkout and has no configured hosted release workflow.
 *
 * Keep this guard so an old or manually configured deploy step stops before calling GitHub.
 */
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
