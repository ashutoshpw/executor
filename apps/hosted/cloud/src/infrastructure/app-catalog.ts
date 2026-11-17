/** The official upstream app feed. This fork reads it but never provisions its bucket or domain. */
import { Config, Effect, Option } from "effect";

/** Where the official Executor project serves its public catalog. */
export const appCatalogOrigin = "https://catalog.executor.sh";

/**
 * The API Worker binding that lists the upstream feed on a deployed stage.
 */
export const appCatalogBinding = Effect.gen(function* () {
  // A second, hand-set value would leave two bindings for one name.
  const configured = yield* Config.String("EXECUTOR_CATALOG_URL").pipe(Config.option);
  if (Option.isSome(configured))
    return yield* Effect.die(
      new Error(
        `Deployed stages read the feed at ${appCatalogOrigin}. ` +
          "Remove EXECUTOR_CATALOG_URL from the deploy environment.",
      ),
    );
  return { EXECUTOR_CATALOG_URL: `${appCatalogOrigin}/index.json` };
});
