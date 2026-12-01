import { createHash } from "node:crypto";
import type { StreamingSha256 } from "../contracts/file-handles.ts";

export const nodeSha256 = (): StreamingSha256 => {
  const hash = createHash("sha256");
  return {
    write: async (chunk) => {
      hash.update(chunk);
    },
    finish: async () => hash.digest("hex"),
  };
};
