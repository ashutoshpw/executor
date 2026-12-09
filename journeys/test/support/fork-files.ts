import { createHash } from "node:crypto";
import { expect } from "@effect/vitest";
import type { ApiDriver } from "@executor-js/lab";
import { Effect, Redacted, Schema } from "effect";
import { answers, decoded } from "./api-apps.ts";

export const Handle = Schema.Struct({
  id: Schema.String,
  sha256: Schema.String,
  size: Schema.Int,
  contentType: Schema.String,
  expiresAt: Schema.String,
});
export type Handle = typeof Handle.Type;

export const Link = Schema.Struct({ url: Schema.String, expiresAt: Schema.String });

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

export const filesPath = (api: ApiDriver) =>
  api.host === "local" ? "/api/files" : `${api.base}/files`;

export const upload = (api: ApiDriver, text: string, contentType: string) =>
  Effect.gen(function* () {
    const stored = yield* api.request("PUT", filesPath(api), {
      text,
      headers: { "x-executor-content-type": contentType },
    });
    yield* answers(stored, 201);
    return yield* decoded(stored, Handle);
  });

export const note = [
  "Quarterly notes",
  "",
  "The files an app keeps are named by handle.",
  "A handle is the same for the same bytes.",
  "",
].join("\n");

export const linkTarget = (api: ApiDriver, link: typeof Link.Type, label: string) => {
  const url = new URL(link.url);
  expect(url.port).toBe(new URL(api.url).port);
  const token = url.pathname.split("/").at(-1) ?? "";
  expect(token).not.toBe("");
  return {
    path: `${url.pathname}${url.search}`,
    secret: { label, value: Redacted.make(token) },
  };
};

export const filesAppSource = (version: string) => ({
  "index.ts": `import { defineApp, object, query, router, string } from "apps";

const store = query(
  {
    description: "Keep some text as a file and return its handle",
    input: object({ text: string({ description: "The text to keep" }) }),
  },
  async (ctx, input) =>
    ctx.blobs.create(new TextEncoder().encode(input.text), { contentType: "text/plain" }),
);

export default defineApp({}, { tools: router({ store }) });
`,
  "package.json": `${JSON.stringify({ name: "files", private: true, type: "module", dependencies: { apps: version } }, null, 2)}\n`,
});
