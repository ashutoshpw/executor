import { checkoutFrameworkDirectory, readFrameworkPackage } from "@executor-js/sdk/node/workerd";
import { Effect, Option } from "effect";
import { appsFrameworkDirectory, appsFrameworkDisabled } from "../contracts/config.ts";

export const selfHostAppsFramework = Effect.gen(function* () {
  if (yield* appsFrameworkDisabled) {
    yield* Effect.logInfo(
      "EXECUTOR_APPS_FRAMEWORK_DISABLED is set: every apps release installs from the npm registry.",
    );
    return undefined;
  }
  const configured = yield* appsFrameworkDirectory;
  if (Option.isSome(configured)) return yield* readFrameworkPackage(configured.value);

  const found = yield* checkoutFrameworkDirectory(import.meta.dirname);
  const directory = Option.getOrElse(found, () => "(no checkout)");
  return yield* readFrameworkPackage(directory).pipe(
    Effect.catchTag("FrameworkPackageUnavailable", (error) =>
      Effect.logWarning(
        `This checkout's apps framework is not built (${error.directory}: ${error.reason}). Run bun run apps:build, or set EXECUTOR_APPS_FRAMEWORK_DIR. Until then every apps release installs from the npm registry, so apps cannot use this host's own framework version.`,
      ).pipe(Effect.as(undefined)),
    ),
  );
});
