export const productionSiteOrigin = "https://executor.sh";

export const parseSiteOrigin = (
  value: string | undefined,
  name = "EXECUTOR_SITE_ORIGIN",
  fallback = productionSiteOrigin,
): string => {
  const origin = value ?? fallback;
  const url = new URL(origin);

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.origin !== origin ||
    url.username !== "" ||
    url.password !== "" ||
    url.pathname !== "/" ||
    url.search !== "" ||
    url.hash !== ""
  ) {
    throw new Error(`${name} must be an HTTP(S) origin without a path, query, or fragment`);
  }

  return url.origin;
};

export const siteOrigin = parseSiteOrigin(process.env.EXECUTOR_SITE_ORIGIN);

export const appOrigin = parseSiteOrigin(
  process.env.EXECUTOR_APP_ORIGIN,
  "EXECUTOR_APP_ORIGIN",
  siteOrigin,
);

export const apiOrigin = parseSiteOrigin(
  process.env.EXECUTOR_API_ORIGIN,
  "EXECUTOR_API_ORIGIN",
  siteOrigin,
);

export const appHref = (path: `/${string}`) => new URL(path, appOrigin).href;
