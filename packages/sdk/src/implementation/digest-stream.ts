import { Hex } from "effect/encoding";
import type { StreamingSha256 } from "../contracts/file-handles.ts";

interface DigestStreamConstructor {
  new (algorithm: string): WritableStream<Uint8Array> & { readonly digest: Promise<ArrayBuffer> };
}

export const digestStreamSha256 = (): StreamingSha256 => {
  const { DigestStream } = crypto as unknown as { DigestStream: DigestStreamConstructor };
  const stream = new DigestStream("SHA-256");
  const writer = stream.getWriter();
  return {
    write: (chunk) => writer.write(chunk),
    finish: async () => {
      await writer.close();
      return Hex.encode(new Uint8Array(await stream.digest));
    },
  };
};
