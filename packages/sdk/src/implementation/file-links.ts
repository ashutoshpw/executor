import { Clock, Effect, Redacted, Schema } from "effect";
import { Base64Url, Hex } from "effect/encoding";
import { safeContentType } from "./file-handles.ts";

export const minFileLinkSeconds = 60;
export const defaultFileLinkSeconds = 15 * 60;
export const maxFileLinkSeconds = 24 * 60 * 60;

const label = "executor file link";
const keyLabel = "executor file link v1";
const version = 1;

const Payload = Schema.Tuple([
  Schema.Literal(label),
  Schema.Literal(version),
  Schema.Literals(["get", "put"]),

  Schema.String,

  Schema.NullOr(Schema.String),

  Schema.NullOr(Schema.String),

  Schema.String,

  Schema.Int,

  Schema.NullOr(Schema.String),

  Schema.NullOr(Schema.String),

  Schema.NullOr(Schema.Int),
]);
const EncodedPayload = Schema.fromJsonString(Payload);

export interface FileLinkClaims {
  readonly operation: "get" | "put";
  readonly owner: string;
  readonly id: string | undefined;
  readonly sha256: string | undefined;

  readonly subject: string;
  readonly expiresAt: number;
  readonly filename: string | undefined;
  readonly contentType: string | undefined;
  readonly maxBytes: number | undefined;
}

export class FileLinkInvalid extends Schema.TaggedError<FileLinkInvalid>()("FileLinkInvalid", {
  reason: Schema.Literals(["malformed", "signature", "expired", "operation"]),
}) {}

export interface IssuedFileLink {
  readonly url: string;
  readonly expiresAt: string;
}

export interface FileLinks {
  readonly signGet: (input: {
    readonly owner: string;
    readonly id: string;
    readonly sha256: string;
    readonly subject: string;
    readonly expiresInSeconds?: number | undefined;
    readonly filename?: string | undefined;
  }) => Effect.Effect<IssuedFileLink>;
  readonly signPut: (input: {
    readonly owner: string;
    readonly subject: string;
    readonly expiresInSeconds?: number | undefined;
    readonly contentType?: string | undefined;
    readonly maxBytes?: number | undefined;
  }) => Effect.Effect<IssuedFileLink>;

  readonly verify: (
    token: string,
    operation: "get" | "put",
  ) => Effect.Effect<FileLinkClaims, FileLinkInvalid>;
}

export const fileLinkPath = "/api/file-links/";

export const maxUploadLinkSeconds = 60 * 60;

const maxFilenameLength = 200;

const clamp = (operation: "get" | "put", seconds: number | undefined) =>
  Math.min(
    operation === "put" ? maxUploadLinkSeconds : maxFileLinkSeconds,
    Math.max(minFileLinkSeconds, seconds ?? defaultFileLinkSeconds),
  );

const deriveKey = (secret: Redacted.Redacted<string>) =>
  Effect.promise(async () => {
    const raw = Hex.decode(Redacted.value(secret));
    if (raw._tag === "Failure") throw new Error("The executor secret is not hexadecimal");
    const root = await crypto.subtle.importKey(
      "raw",
      Uint8Array.from(raw.success),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const derived = await crypto.subtle.sign("HMAC", root, new TextEncoder().encode(keyLabel));
    return crypto.subtle.importKey("raw", derived, { name: "HMAC", hash: "SHA-256" }, false, [
      "sign",
      "verify",
    ]);
  });

export const makeFileLinks = (options: {
  readonly secret: Redacted.Redacted<string>;
  readonly origin: string;
}): Effect.Effect<FileLinks> =>
  Effect.map(deriveKey(options.secret), (key) => {
    const text = new TextEncoder();
    const sign = (payload: typeof Payload.Type) =>
      Effect.promise(async () => {
        const encoded = Base64Url.encode(JSON.stringify(payload));
        const mac = await crypto.subtle.sign("HMAC", key, text.encode(encoded));
        return `${encoded}.${Base64Url.encode(new Uint8Array(mac))}`;
      });
    const issued = (
      operation: "get" | "put",
      claims: Pick<
        FileLinkClaims,
        "owner" | "id" | "sha256" | "subject" | "filename" | "contentType" | "maxBytes"
      >,
      expiresInSeconds: number | undefined,
    ) =>
      Effect.gen(function* () {
        const now = yield* Clock.currentTimeMillis;
        const expiresAt = now + clamp(operation, expiresInSeconds) * 1000;
        const token = yield* sign([
          label,
          version,
          operation,
          claims.owner,
          claims.id ?? null,
          claims.sha256 ?? null,
          claims.subject,
          expiresAt,
          claims.filename ?? null,
          claims.contentType ?? null,
          claims.maxBytes ?? null,
        ]);
        return {
          url: new URL(`${fileLinkPath}${token}`, options.origin).href,
          expiresAt: new Date(expiresAt).toISOString(),
        };
      });
    return {
      signGet: (input) =>
        issued(
          "get",
          {
            owner: input.owner,
            id: input.id,
            sha256: input.sha256,
            subject: input.subject,
            filename: input.filename?.slice(0, maxFilenameLength),
            contentType: undefined,
            maxBytes: undefined,
          },
          input.expiresInSeconds,
        ),
      signPut: (input) =>
        issued(
          "put",
          {
            owner: input.owner,
            id: undefined,
            sha256: undefined,
            subject: input.subject,
            filename: undefined,
            contentType:
              input.contentType === undefined ? undefined : safeContentType(input.contentType),
            maxBytes: input.maxBytes,
          },
          input.expiresInSeconds,
        ),
      verify: (token, operation) =>
        Effect.gen(function* () {
          const parts = token.split(".");
          const [encoded, mac] = parts;
          if (parts.length !== 2 || encoded === undefined || mac === undefined)
            return yield* new FileLinkInvalid({ reason: "malformed" });
          const signature = Base64Url.decode(mac);

          if (signature._tag === "Failure" || Base64Url.encode(signature.success) !== mac)
            return yield* new FileLinkInvalid({ reason: "malformed" });
          const valid = yield* Effect.promise(() =>
            crypto.subtle.verify(
              "HMAC",
              key,
              Uint8Array.from(signature.success),
              text.encode(encoded),
            ),
          );
          if (!valid) return yield* new FileLinkInvalid({ reason: "signature" });
          const payload = yield* Base64Url.decodeString(encoded).pipe(
            Effect.fromResult,
            Effect.flatMap(Schema.decodeUnknownEffect(EncodedPayload)),
            Effect.mapError(() => new FileLinkInvalid({ reason: "malformed" })),
          );
          const [
            ,
            ,
            found,
            owner,
            id,
            sha256,
            subject,
            expiresAt,
            filename,
            contentType,
            maxBytes,
          ] = payload;
          if ((yield* Clock.currentTimeMillis) >= expiresAt)
            return yield* new FileLinkInvalid({ reason: "expired" });
          if (found !== operation) return yield* new FileLinkInvalid({ reason: "operation" });
          return {
            operation: found,
            owner,
            id: id ?? undefined,
            sha256: sha256 ?? undefined,
            subject,
            expiresAt,
            filename: filename ?? undefined,
            contentType: contentType ?? undefined,
            maxBytes: maxBytes ?? undefined,
          };
        }),
    } satisfies FileLinks;
  });
