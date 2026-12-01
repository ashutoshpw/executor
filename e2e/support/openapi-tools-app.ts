export const openapiToolsApp = (
  api: string,
  askAbout: ReadonlyArray<string> = ["PostRefunds"],
  options: { readonly accountScope?: "app" | "user"; readonly composeClient?: boolean } = {},
) => {
  const accountScope = options.accountScope ?? "app";
  const account = accountScope === "user" ? "accounts.user.stripe.mine" : "accounts.app.stripe";
  const http = options.composeClient
    ? 'account.http.pipe(HttpClient.mapRequest(HttpClientRequest.setHeader("x-openapi-composed", "1")))'
    : "account.http";
  return {
    path: "index.ts",
    content: `import { Accounts, McpServer, Provider } from "apps";
import { OpenApi } from "apps/openapi";
import { Effect, Layer } from "effect";
import { McpProtocol } from "effect/ai";
import { HttpClient, HttpClientRequest } from "effect/http";

export const accounts = Accounts.declare({
  ${accountScope}: {
    stripe: Provider.apiKey({ name: "Stripe", label: "Stripe key", hosts: [${JSON.stringify(new URL(api).host)}] }),
  },
});

export const Stripe = OpenApi.tools({
  prefix: "stripe",
  description: "Stripe customers, charges and refunds.",
  source: { url: ${JSON.stringify(`${api}/openapi.json`)} },
  allowedOrigin: ${JSON.stringify(api)},
  http: Effect.map(${account}, (account) => ${http}),
  operations: { allow: ["GetCustomers", "PostRefunds", "GetAway"] },
  approval: ({ tool }) => (${JSON.stringify(askAbout)}.includes(tool) ? "ask" : undefined),
});

export const app = Layer.mergeAll(Stripe).pipe(
  Layer.provide(
    McpServer.layerHttpRequestScoped({
      name: "stripe-tools",
      version: "1.0.0",
      path: "/mcp",
      protocols: [McpProtocol.v2026_07_28],
    }),
  ),
);
`,
  };
};

export const openapiToolsManifest = {
  path: "package.json",
  content: JSON.stringify({
    name: "stripe-tools",
    private: true,
    type: "module",
    dependencies: { apps: "2.0.0-next.4", effect: "4.1.6" },
  }),
};
