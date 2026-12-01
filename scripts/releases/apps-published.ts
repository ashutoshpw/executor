import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect } from "effect";
import { AppsReleaseMismatch } from "./apps-package.ts";

const mode = process.argv.some((argument) => argument === "--publish" || argument === "--await");

NodeRuntime.runMain(
  Effect.fail(
    new AppsReleaseMismatch({
      message: mode
        ? "This fork does not publish or await the upstream apps package. Hosts serve the framework from this checkout; no npm request was made."
        : "This fork does not check the upstream apps package. Hosts serve the framework from this checkout; no npm request was made.",
    }),
  ).pipe(Effect.provide(NodeServices.layer)),
);
