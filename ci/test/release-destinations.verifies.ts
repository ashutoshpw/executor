import type { TestFile } from "@executor-js/test-policy";

export default {
  id: "ci-release-destinations",
  kind: "invariant",
  tests: {
    "commands-refuse-upstream-destinations": {
      title:
        "every ci release command that takes a destination refuses both the public and the rehearsal destination, naming the upstream surfaces they target, before it reads or writes anything",
      invariant: "release-commands-refuse-upstream-destinations",
    },
    "publisher-refuses-upstream-destinations": {
      title:
        "the publisher refuses a destination with an upstream release, feed, tap, image or export target, or an upstream npm registry it publishes to, before it runs any command, and goes on for a destination whose targets are all the fork's",
      invariant: "release-publisher-refuses-upstream-destinations",
    },
  },
} as const satisfies TestFile;
