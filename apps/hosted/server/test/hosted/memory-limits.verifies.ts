import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "hosted-memory-limits",
  kind: "surface",
  surfaces: ["cloud-api", "self-host-api"],
  tests: {
    "brief-stays-short": {
      title:
        "the starting brief holds at most 25 memories and 3,000 characters of whole text in each part and 30 topics, and says which parts have more",
      verifies: [
        "http cloud GET /api/organizations/:organization/memories/brief",
        "http self-host GET /api/organizations/:organization/memories/brief",
      ],
    },
  },
} as const satisfies TestFile;
