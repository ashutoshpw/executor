import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "hosted-usage-memory-count",
  kind: "invariant",
  tests: {
    "stores-only-the-number": {
      title:
        "the usage record of a memory search, starting brief or save holds how many memories it returned, and neither their text nor the words searched for",
      invariant: "hosted-usage-memory-search-stores-only-the-number",
    },
  },
} as const satisfies TestFile;
