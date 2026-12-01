import { Config, Effect, Option } from "effect";

export const appCatalogOrigin = "https://catalog.executor.sh";

export const appCatalogBinding = Effect.gen(function* () {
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
