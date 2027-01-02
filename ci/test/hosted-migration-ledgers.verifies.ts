import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "ci-hosted-migration-ledgers",
  kind: "invariant",
  tests: {
    "every-shipped-ledger-upgrades-keeping-its-data": {
      title:
        "a hosted database whose migration ledger was written by this fork, by its older layout or by upstream upgrades to one current ledger, keeps the rows the applied steps hold, and a second run changes nothing",
      invariant: "hosted-ledgers-upgrade-keep-data-and-repeat-cleanly",
    },
    "usage-records-step-recorded-gains-only-memories": {
      title:
        "a hosted database whose ledger already records the usage records step after a complete ledger gains only the memories step and its tables",
      invariant: "hosted-usage-records-step-recorded-gains-only-memories",
    },
    "memories-step-recorded-is-accepted-untouched": {
      title:
        "a hosted database whose ledger already records the memories step after a complete ledger is accepted and left as it was",
      invariant: "hosted-memories-step-recorded-is-accepted-untouched",
    },
    "unknown-ledger-changes-nothing": {
      title:
        "a hosted database whose migration ledger no shipped build wrote is refused as an unsupported ledger, with the ledger and the product's tables as they were",
      invariant: "hosted-unknown-ledger-refused-untouched",
    },
  },
} as const satisfies TestFile;
