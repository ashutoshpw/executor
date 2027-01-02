import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "hosted-memory-checks",
  kind: "surface",
  surfaces: ["cloud-api", "self-host-api"],
  tests: {
    "similar-pairs": {
      title:
        "saving a changed or reworded fact answers with the earlier one, and saving a different fact about the same subject does not",
      verifies: [
        "http cloud POST /api/organizations/:organization/memories",
        "http self-host POST /api/organizations/:organization/memories",
      ],
    },
    "check-day": {
      title: "a memory needs checking from the day chosen, in UTC, and not the day before",
      verifies: [
        "http cloud POST /api/organizations/:organization/memories",
        "http self-host POST /api/organizations/:organization/memories",
      ],
    },
  },
} as const satisfies TestFile;
