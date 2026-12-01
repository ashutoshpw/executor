import { Schema } from "effect";
import { driver } from "./platform.ts";

export const cookieOf = (headers: Headers) =>
  headers
    .getSetCookie()
    .map((part) => part.split(";")[0] ?? "")
    .filter((pair) => !pair.endsWith("="))
    .join("; ");

export const instanceClient = (origin: string) => ({
  request: (cookie: string, method: "GET" | "POST", path: string, data?: unknown) =>
    driver(`${method} ${path}`, () =>
      fetch(`${origin}${path}`, {
        method,
        headers: {
          origin,
          ...(data === undefined ? {} : { "content-type": "application/json" }),
          ...(cookie === "" ? {} : { cookie }),
        },
        ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      }).then((response) =>
        response.text().then((text) => ({
          status: response.status,
          body: (text === "" ? null : JSON.parse(text)) as unknown,
          cookie: cookieOf(response.headers),
        })),
      ),
    ),

  decode: <S extends Schema.Decoder<unknown>>(schema: S, value: unknown) =>
    Schema.decodeUnknownEffect(schema)(value),
});
