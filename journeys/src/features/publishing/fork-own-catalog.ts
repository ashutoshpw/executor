import type { Feature } from "../../contracts/feature.ts";
import { http, reach } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "publishing.fork-own-catalog",
  title: "Own app catalog",
  summary:
    "Serve the apps published on a self-hosted server from its own public catalog, and install from that catalog beside the upstream registry.",
  reaches: [
    reach(
      "self-host-api",
      ["Read the server's public registry without signing in"],
      [
        http("GET", "/api/registry/apps"),
        http("GET", "/api/registry/source"),
        http("GET", "/api/registry/file"),
      ],
    ),
    reach(
      "local-api",
      ["Call the local HTTP API with the server's API key"],
      [http("GET", "/v1/publications/catalog")],
    ),
  ],
  behaviors: [
    {
      id: "public-registry",
      outcome: "works",
      observed:
        "Without signing in, a self-hosted server lists the apps published to its own catalog and returns each one's published source and files.",
      proof: "An app published on that server is listed with the files of its published commit.",
      surfaces: ["self-host-api"],
    },
    {
      id: "own-listings-only",
      outcome: "works",
      observed:
        "The public registry of a self-hosted server serves only the listings published on it, not the upstream registry's.",
      proof: "A listing that exists only upstream is not in the list.",
      surfaces: ["self-host-api"],
    },
    {
      id: "unknown-listing",
      outcome: "refuses",
      observed:
        "Asking the public registry for a listing or file that is not published is refused.",
      proof: "No source is returned.",
      surfaces: ["self-host-api"],
    },
    {
      id: "layered-catalog",
      outcome: "works",
      observed:
        "With the API key, the catalog lists the listings this executor can install: its own and its upstream registry's, its own winning when both have the same name.",
      proof: "A listing published on this executor appears once, from this executor.",
      surfaces: ["local-api"],
    },
  ],
};
