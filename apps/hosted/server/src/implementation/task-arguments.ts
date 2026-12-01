export const maskedValue = "[masked]";
export const truncationMarker = "…[truncated]";

export const maxStoredArgumentBytes = 4096;
const maxDepth = 12;
const maxNodes = 5_000;

const credentialKey =
  /password|passwd|pass|pwd|passphrase|secret|token|api[_-]?key|apikey|auth|authorization|cookie|credential|bearer|private[_-]?key|session|dsn|connection.?string|access.?key|signing.?key|encryption.?key|license.?key|(^|[_-])key$/i;

const camelKey = /[a-z]Key$/;

const credentialName = (name: string) => credentialKey.test(name) || camelKey.test(name);

const pairNameFields: ReadonlyArray<string> = ["name", "key", "header", "headerName", "field"];
const pairValueFields: ReadonlyArray<string> = ["value", "val"];

const credentialValues: ReadonlyArray<RegExp> = [
  /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g,
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  /\bBasic\s+[A-Za-z0-9+/=]{8,}/g,

  /\b(?:sk|rk)-[A-Za-z0-9_-]{16,}/g,
  /\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/g,

  /\bgh[pousr]_[A-Za-z0-9]{20,}/g,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,

  /\bxox[abprs]-[A-Za-z0-9-]{10,}/g,

  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,

  /\bAIza[0-9A-Za-z_-]{30,}/g,
  /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g,
  /\bnpm_[A-Za-z0-9]{20,}/g,

  /-----BEGIN [A-Z0-9 ]+-----[\s\S]*?(?:-----END [A-Z0-9 ]+-----|$)/g,
];

const urlCredentials = /:\/\/[^\s/:@]+:[^\s/@]+@/g;

export const maskText = (value: string): string => {
  let text = value.replace(urlCredentials, `://${maskedValue}@`);
  for (const pattern of credentialValues) text = text.replace(pattern, maskedValue);
  return text;
};

export interface MaskPosition {
  readonly parent: Readonly<Record<string, unknown>> | undefined;
  readonly key: string | undefined;
}

export type MaskIntercept = (node: unknown, at: MaskPosition) => unknown;

export const maskArguments = (
  value: unknown,
  extraKeys: ReadonlyArray<string> = [],
  intercept?: MaskIntercept,
): unknown => {
  const extra = new Set(
    extraKeys.map((key) => key.trim().toLowerCase()).filter((key) => key !== ""),
  );
  const seen = new WeakSet<object>();
  let nodes = 0;
  const isSecretName = (name: string) =>
    credentialName(name) || extra.has(name.trim().toLowerCase());
  const maskObject = (node: object, depth: number) => {
    const fields = node as Record<string, unknown>;

    const secretPair = pairNameFields.some((field) => {
      const name = fields[field];
      return typeof name === "string" && isSecretName(name);
    });
    return Object.fromEntries(
      Object.entries(fields).map(([key, item]) => [
        key,
        isSecretName(key) || (secretPair && pairValueFields.includes(key))
          ? maskedValue
          : visit(item, depth + 1, { parent: fields, key }),
      ]),
    );
  };
  const noPosition: MaskPosition = { parent: undefined, key: undefined };
  const visit = (node: unknown, depth: number, at: MaskPosition = noPosition): unknown => {
    nodes += 1;
    if (nodes > maxNodes) return "[omitted]";
    const replaced = intercept?.(node, at);
    if (replaced !== undefined) return replaced;
    if (typeof node === "string") return maskText(node);
    if (typeof node === "bigint") return node.toString();
    if (typeof node === "function" || typeof node === "symbol") return undefined;
    if (typeof node !== "object" || node === null) return node;
    if (seen.has(node)) return "[circular]";
    if (depth >= maxDepth) return "[depth limit]";
    seen.add(node);
    const masked = Array.isArray(node)
      ? node.map((item) => visit(item, depth + 1))
      : maskObject(node, depth);
    seen.delete(node);
    return masked;
  };
  return visit(value, 0);
};

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export const truncateUtf8 = (
  text: string,
  maxBytes: number = maxStoredArgumentBytes,
  marker: string = truncationMarker,
): string => {
  const bytes = encoder.encode(text);
  if (bytes.byteLength <= maxBytes) return text;
  let end = Math.max(0, maxBytes - encoder.encode(marker).byteLength);

  while (end > 0 && ((bytes[end] ?? 0) & 0xc0) === 0x80) end -= 1;
  return decoder.decode(bytes.subarray(0, end)) + marker;
};

export const storedArguments = (
  value: unknown,
  extraKeys: ReadonlyArray<string> = [],
): string | undefined => {
  if (value === undefined) return undefined;
  const text = JSON.stringify(maskArguments(value, extraKeys));
  return text === undefined ? undefined : truncateUtf8(text);
};
