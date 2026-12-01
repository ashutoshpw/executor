import { BlobHandle } from "apps/contracts";
import { fileResourceUri } from "@executor-js/mcp";
import type { FileTransfer } from "@executor-js/sdk/blobs";
import { storeBytes } from "@executor-js/sdk/file-transfer";
import { Effect, Option, Result, Schema, Semaphore } from "effect";
import { Base64 } from "effect/encoding";
import { maskArguments, maskText, truncateUtf8, type MaskIntercept } from "./task-arguments.ts";

export const maxStoredResponseBytes = 16_384;

const maxMediaPerResponse = 10;

const maxMediaBytes = 25 * 1024 * 1024;

const minBase64Length = 1024;

const encoder = new TextEncoder();

export interface PendingMedia {
  readonly base64: string;
  readonly contentType: string;

  readonly size: number;
}

export interface PreparedResponse {
  readonly media: ReadonlyArray<PendingMedia>;

  readonly finish: (replacements: ReadonlyArray<string>) => string | undefined;
}

const formatSize = (bytes: number) => {
  const part = (value: number, unit: string) =>
    `${value >= 10 ? Math.round(value) : Number(value.toFixed(1))} ${unit}`;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return part(bytes / 1024, "KB");
  if (bytes < 1024 * 1024 * 1024) return part(bytes / (1024 * 1024), "MB");
  return part(bytes / (1024 * 1024 * 1024), "GB");
};

export const unsavedMedia = (contentType: string, size: number) =>
  `[${contentType.slice(0, 100)}, ${formatSize(size)}, not saved]`;

const decodedLength = (base64: string) => {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
};

const startsWith = (bytes: Uint8Array, offset: number, text: string) =>
  [...text].every((character, index) => bytes[offset + index] === character.charCodeAt(0));

const signatureType = (bytes: Uint8Array): string | undefined => {
  if (bytes[0] === 0x89 && startsWith(bytes, 1, "PNG")) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (startsWith(bytes, 0, "GIF8")) return "image/gif";
  if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WEBP")) return "image/webp";
  if (startsWith(bytes, 0, "RIFF") && startsWith(bytes, 8, "WAVE")) return "audio/wav";
  if (startsWith(bytes, 0, "%PDF")) return "application/pdf";
  if (startsWith(bytes, 0, "ID3") || (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0))
    return "audio/mpeg";
  if (startsWith(bytes, 0, "OggS")) return "audio/ogg";
  if (startsWith(bytes, 4, "ftyp")) return "video/mp4";
  return undefined;
};

const pureBase64 = /^[A-Za-z0-9+/]+={0,2}$/u;
const dataUriPrefix = /^data:([A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+)(?:;[^;,]*)*;base64,/u;

const base64Signature = (text: string): string | undefined => {
  if (text.length < 16 || text.length % 4 !== 0 || !pureBase64.test(text)) return undefined;

  const head = Base64.decode(text.slice(0, 16));
  return Result.isSuccess(head) ? signatureType(head.success) : undefined;
};

const base64FileType = (text: string): string | undefined =>
  text.length < minBase64Length ? undefined : base64Signature(text);

const savableDeclared = /^(?:image|audio|video)\/|^application\/pdf$/iu;

const declaredMediaType = (text: string, declared: string): string | undefined => {
  const detected = base64Signature(text);
  if (detected === undefined) return undefined;
  const kind = (type: string) => type.toLowerCase().split("/", 1)[0];
  return savableDeclared.test(declared) && kind(declared) === kind(detected) ? declared : detected;
};

export const prepareResponse = (
  value: unknown,
  options: {
    readonly organization: string;
    readonly extraKeys: ReadonlyArray<string>;
    readonly limit: number;
  },
): PreparedResponse => {
  const limit = Math.min(options.limit, maxMediaBytes);
  const media: PendingMedia[] = [];

  const nonce = crypto.randomUUID();
  const mark = (index: number) => `@@media:${nonce}:${index}@@`;
  const take = (base64: string, contentType: string) => {
    const size = decodedLength(base64);
    if (media.length >= maxMediaPerResponse || size > limit) return unsavedMedia(contentType, size);
    media.push({ base64, contentType, size });
    return mark(media.length - 1);
  };

  const unchanged = (text: string) => maskText(text) === text;
  const intercept: MaskIntercept = (node, at) => {
    if (typeof node === "string") {
      if (node.length === 0) return undefined;
      const uri = dataUriPrefix.exec(node);
      if (uri !== null) {
        const payload = node.slice(uri[0].length);

        if (decodedLength(payload) <= limit && !unchanged(payload)) return undefined;
        return take(payload, uri[1] ?? "");
      }
      const mimeType = at.parent?.mimeType;
      const block = at.parent?.type;
      const declared =
        typeof mimeType === "string" &&
        ((at.key === "data" && (block === "image" || block === "audio")) || at.key === "blob");
      const type =
        declared && typeof mimeType === "string"
          ? declaredMediaType(node, mimeType)
          : base64FileType(node);
      if (type === undefined) return undefined;
      if (decodedLength(node) <= limit && !unchanged(node)) return undefined;
      return take(node, type);
    }
    if (
      typeof node === "object" &&
      node !== null &&
      !Array.isArray(node) &&
      Schema.is(BlobHandle)(node)
    )
      return fileResourceUri(options.organization, node.id);
    return undefined;
  };
  const json = JSON.stringify(maskArguments(value, options.extraKeys, intercept));
  const marks = new RegExp(`@@media:${nonce}:(\\d+)@@`, "gu");
  return {
    media,
    finish: (replacements) => {
      if (json === undefined) return undefined;

      const text = json.replace(marks, (_, index: string) =>
        JSON.stringify(replacements[Number(index)] ?? unsavedMedia("media", 0)).slice(1, -1),
      );
      const total = encoder.encode(text).byteLength;
      return total <= maxStoredResponseBytes
        ? text
        : truncateUtf8(text, maxStoredResponseBytes, `…[truncated, ${formatSize(total)} total]`);
    },
  };
};

const saves = Semaphore.makeUnsafe(16);

export const saveResponseMedia = (input: {
  readonly transfer: FileTransfer;
  readonly organization: string;
  readonly owner: string;
  readonly appId: string;
  readonly media: ReadonlyArray<PendingMedia>;
}) =>
  Effect.forEach(input.media, (item) =>
    Effect.gen(function* () {
      const bytes = Base64.decode(item.base64);
      if (Result.isFailure(bytes)) return unsavedMedia(item.contentType, item.size);
      const handle = yield* storeBytes({
        userContent: input.transfer.userContent,
        owner: input.owner,
        appId: input.appId,
        contentType: item.contentType,
        bytes: bytes.success,
        maxBytes: maxMediaBytes,
      });
      return fileResourceUri(input.organization, handle.id);
    }).pipe(Effect.catchCause(() => Effect.succeed(unsavedMedia(item.contentType, item.size)))),
  ).pipe(
    saves.withPermitsIfAvailable(1),
    Effect.map(
      Option.getOrElse(() => input.media.map((item) => unsavedMedia(item.contentType, item.size))),
    ),
  );
