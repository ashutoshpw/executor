import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "local-storage-ledgers",
  kind: "invariant",
  tests: {
    "every-shipped-store-upgrades-keeping-its-data": {
      title:
        "a local store first migrated by this fork, by upstream or not at all opens with its file handles and tool calls kept, both features usable, and a later start changing nothing",
      invariant: "local-store-upgrades-keep-data-from-every-shipped-ledger",
    },
  },
} as const satisfies TestFile;
