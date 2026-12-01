import { Effect, Exit, Schema, Stream } from "effect";
import {
  BlobError,
  BlobIntegrityError,
  BlobNotFound,
  BlobTooLarge,
  BlobUnavailable,
  BlobUpstreamFailed,
  type BlobHandle,
} from "apps/contracts";
import type { BlobKey, BlobStorage } from "../contracts/blobs.ts";
import type { BlobBegun, StreamingSha256 } from "../contracts/file-handles.ts";

const idleChunkSeconds = 30;

const slowestBytesPerSecond = 32 * 1024;
const minimumTransferSeconds = 60;

export interface TransferPorts {
  readonly commit: (input: {
    readonly id: string;
    readonly size: number;
    readonly sha256: string;
  }) => Effect.Effect<{ readonly handle: BlobHandle; readonly deduped: boolean }, BlobError>;

  readonly touch: (id: string) => Effect.Effect<unknown, unknown>;

  readonly abort: (id: string) => Effect.Effect<unknown, unknown>;
}

export interface StoredTransfer {
  readonly begun: BlobBegun;
  readonly store: BlobStorage;
  readonly hasher: () => StreamingSha256;
  readonly source: Stream.Stream<Uint8Array, BlobError>;
  readonly ports: TransferPorts;

  readonly declare: Effect.Effect<number | undefined, BlobError>;

  readonly limit?: number | undefined;

  readonly expected?: { readonly size?: number | undefined; readonly sha256?: string | undefined };

  readonly release?: Effect.Effect<void>;
}

export const storeTransfer = (transfer: StoredTransfer): Effect.Effect<BlobHandle, BlobError> => {
  const { begun, store, ports } = transfer;
  const key = begun.key as BlobKey;
  const limit = transfer.limit ?? begun.maxFileBytes;
  const removeObject = store
    .remove(key)
    .pipe(Effect.catch(() => Effect.logWarning("A file transfer's object could not be removed")));

  const discard = removeObject.pipe(
    Effect.andThen(
      ports
        .abort(begun.id)
        .pipe(
          Effect.catch(() => Effect.logWarning("A file transfer's reservation was not dropped")),
        ),
    ),
  );

  let commit: "none" | "sent" | "refused" = "none";
  const run = Effect.gen(function* () {
    const declared = yield* transfer.declare;
    const digest = transfer.hasher();
    let counted = 0;
    const written = yield* store
      .putStream(
        key,
        transfer.source.pipe(
          Stream.timeoutOrElse({
            duration: `${idleChunkSeconds} seconds`,
            orElse: () => Stream.fail(new BlobUpstreamFailed({ reason: "transport" })),
          }),
          Stream.mapEffect((chunk) =>
            Effect.suspend((): Effect.Effect<Uint8Array, BlobError> => {
              counted += chunk.byteLength;
              if (counted > limit) return Effect.fail(new BlobTooLarge({ maximum: limit }));
              return Effect.tryPromise({
                try: () => digest.write(chunk),
                catch: () => new BlobUnavailable(),
              }).pipe(Effect.as(chunk));
            }),
          ),
        ),
        declared === undefined ? {} : { size: declared },
      )
      .pipe(
        Effect.mapError((error): BlobError =>
          Schema.is(BlobError)(error)
            ? error
            : declared !== undefined && counted !== declared
              ? new BlobIntegrityError({ reason: "size" })
              : new BlobUnavailable(),
        ),
        Effect.map(() => counted),
      );
    const expected = transfer.expected;
    if (expected?.size !== undefined && written !== expected.size)
      return yield* new BlobIntegrityError({ reason: "size" });
    const hash = yield* Effect.tryPromise({
      try: () => digest.finish(),
      catch: () => new BlobUnavailable(),
    });
    if (expected?.sha256 !== undefined && expected.sha256.toLowerCase() !== hash)
      return yield* new BlobIntegrityError({ reason: "sha256" });
    commit = "sent";
    const committed = yield* ports.commit({ id: begun.id, size: written, sha256: hash }).pipe(
      Effect.tapError((error) =>
        Effect.sync(() => {
          if (Schema.is(BlobNotFound)(error) || Schema.is(BlobTooLarge)(error)) commit = "refused";
        }),
      ),
    );

    if (committed.deduped) yield* removeObject;
    return committed.handle;
  });

  const renewal = ports
    .touch(begun.id)
    .pipe(Effect.ignore, Effect.delay(`${begun.renewSeconds} seconds`), Effect.forever);
  const deadline = Math.max(minimumTransferSeconds, Math.ceil(limit / slowestBytesPerSecond));
  const bounded = run.pipe(
    Effect.timeoutOrElse({
      duration: `${deadline} seconds`,
      orElse: () => Effect.fail(new BlobUpstreamFailed({ reason: "transport" })),
    }),
  );
  return Effect.raceFirst(bounded, renewal).pipe(
    Effect.onExit((exit) =>
      Exit.isSuccess(exit)
        ? Effect.void
        : Effect.andThen(
            transfer.release ?? Effect.void,

            commit === "sent" ? Effect.void : discard,
          ),
    ),
  );
};
