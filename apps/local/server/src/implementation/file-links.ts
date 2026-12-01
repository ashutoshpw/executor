import { BlobUnavailable } from "apps/contracts";
import type { Executor } from "@executor-js/sdk/core";
import { FileTransferHost } from "@executor-js/sdk/blobs";
import { fileTransferError, redeemFileLink } from "@executor-js/sdk/file-transfer";
import { Effect } from "effect";
import { HttpRouter } from "effect/http";

export const localFileLink = (executor: Executor) =>
  Effect.gen(function* () {
    const params = yield* HttpRouter.params;
    const transfer = executor[FileTransferHost];
    if (transfer === undefined) return fileTransferError(new BlobUnavailable());
    return yield* redeemFileLink({
      transfer,
      token: params["*"] ?? "",
      authorize: () => Effect.succeed(true),
    });
  });
