import { Cookies, HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { Effect, Schedule, Schema } from "effect";
import { JourneyStepFailed, journeyDefaults } from "../contracts/journey.ts";
import { scaled } from "../contracts/time-scale.ts";
import { freshConnectionHttpClient } from "./fresh-connections.ts";
import { clientAddressHeaders, type HostedSession } from "./hosted.ts";

const Apps = Schema.Array(Schema.Struct({ id: Schema.String, name: Schema.String }));
const Links = Schema.Array(Schema.Struct({ requirement: Schema.String }));

const step = "wait until the organization's Executor app is installed and linked";

export const executorAppReady = (options: {
  readonly baseUrl: string;
  readonly session: HostedSession;
}) =>
  Effect.gen(function* () {
    const http = yield* HttpClient.HttpClient.pipe(Effect.provide(freshConnectionHttpClient));
    const { session } = options;
    const apps = `${options.baseUrl}/api/organizations/${session.organization.id}/apps`;
    const read = <A, I>(url: string, schema: Schema.Codec<A, I>) =>
      http
        .execute(
          HttpClientRequest.get(url).pipe(
            HttpClientRequest.setHeaders({
              cookie: Cookies.toCookieHeader(session.cookies),
              origin: options.baseUrl,
              ...clientAddressHeaders(session.from),
            }),
          ),
        )
        .pipe(
          Effect.flatMap(HttpClientResponse.filterStatusOk),
          Effect.flatMap((response) => response.json),
          Effect.flatMap(Schema.decodeUnknownEffect(schema)),
          Effect.mapError(
            (error) => new JourneyStepFailed({ surface: "api", step, detail: error.message }),
          ),
        );
    const state = Effect.gen(function* () {
      const app = (yield* read(apps, Apps)).find((candidate) => candidate.name === "Executor");
      if (app === undefined) return "not installed";
      const links = yield* read(`${apps}/${app.id}/accounts/user`, Links);
      return links.some((link) => link.requirement === "service") ? "ready" : "not linked";
    });
    yield* Effect.repeat(state, {
      schedule: Schedule.spaced("100 millis"),
      until: (seen) => seen === "ready",
    }).pipe(
      Effect.timeoutOrElse({
        duration: `${scaled(journeyDefaults.stepWithinSeconds)} seconds`,
        orElse: () =>
          state.pipe(
            Effect.flatMap((seen) =>
              Effect.fail(
                new JourneyStepFailed({
                  surface: "api",
                  step,
                  detail: `after ${scaled(journeyDefaults.stepWithinSeconds)} seconds the Executor app was ${seen}`,
                }),
              ),
            ),
          ),
      }),
    );
  });
