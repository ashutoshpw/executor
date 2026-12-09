import { expect } from "@effect/vitest";
import type { ApiDriver } from "@executor-js/lab";
import { Effect, Schema } from "effect";
import { journey } from "../src/implementation/harness.ts";
import {
  maskedNamesCloud,
  maskedNamesSelfHost,
  settingsCloud,
  settingsSelfHost,
} from "../src/journeys/fork-insights.ts";
import { answers, decoded } from "./support/api-apps.ts";

const Settings = Schema.Struct({
  recordArguments: Schema.Boolean,
  recordResponses: Schema.Boolean,
  retentionDays: Schema.Literals([7, 30, 90]),
  extraMaskedKeys: Schema.Array(Schema.String),
  available: Schema.Boolean,
});
const Tagged = Schema.Struct({ _tag: Schema.String });

const settingsPath = (api: ApiDriver) => `${api.base}/task-insights-settings`;

const readSettings = (api: ApiDriver) =>
  Effect.gen(function* () {
    const read = yield* api.request("GET", settingsPath(api));
    yield* answers(read, 200);
    return yield* decoded(read, Settings);
  });

const save = (
  api: ApiDriver,
  settings: {
    readonly recordArguments: boolean;
    readonly recordResponses: boolean;
    readonly retentionDays: 7 | 30 | 90;
    readonly extraMaskedKeys: ReadonlyArray<string>;
  },
) => api.request("PUT", settingsPath(api), { body: settings });

const settingsBody = (api: ApiDriver) =>
  Effect.gen(function* () {
    const defaults = yield* readSettings(api);
    expect(defaults).toMatchObject({
      recordArguments: true,
      recordResponses: true,
      retentionDays: 30,
      extraMaskedKeys: [],
    });
    const saved = yield* save(api, {
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", " Customer ID ", "customer id", ""],
    });
    yield* answers(saved, 200);
    expect(yield* decoded(saved, Settings)).toMatchObject({
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", "Customer ID"],
    });
    const reread = yield* readSettings(api);
    expect(reread).toMatchObject({
      recordArguments: false,
      recordResponses: true,
      retentionDays: 90,
      extraMaskedKeys: ["nickname", "Customer ID"],
    });
  });

journey(settingsCloud, ({ api }) => settingsBody(api));
journey(settingsSelfHost, ({ api }) => settingsBody(api));

const maskedNamesBody = (api: ApiDriver) =>
  Effect.gen(function* () {
    const kept = {
      recordArguments: true,
      recordResponses: false,
      retentionDays: 7,
      extraMaskedKeys: ["nickname"],
    } as const;
    yield* answers(yield* save(api, kept), 200);
    const unchanged = (expected: Schema.Schema.Type<typeof Settings>) =>
      readSettings(api).pipe(Effect.map((now) => expect(now).toEqual(expected)));
    const before = yield* readSettings(api);
    expect(before).toMatchObject(kept);

    const names = (count: number) =>
      Array.from({ length: count }, (_, index) => `name-${index + 1}`);
    const tooMany = yield* save(api, { ...kept, extraMaskedKeys: names(51) });
    yield* answers(tooMany, 400);
    expect((yield* decoded(tooMany, Tagged))._tag).toBe("TaskInsightsSettingsInvalid");
    yield* unchanged(before);

    const tooLong = yield* save(api, { ...kept, extraMaskedKeys: ["x".repeat(65)] });
    yield* answers(tooLong, 400);
    expect((yield* decoded(tooLong, Tagged))._tag).toBe("TaskInsightsSettingsInvalid");
    yield* unchanged(before);

    const longest = "y".repeat(64);
    const edge = yield* save(api, { ...kept, extraMaskedKeys: [longest] });
    yield* answers(edge, 200);
    expect((yield* readSettings(api)).extraMaskedKeys).toEqual([longest]);

    const fifty = yield* save(api, { ...kept, extraMaskedKeys: names(50) });
    yield* answers(fifty, 200);
    expect((yield* readSettings(api)).extraMaskedKeys).toEqual(names(50));
  });

journey(maskedNamesCloud, ({ api }) => maskedNamesBody(api));
journey(maskedNamesSelfHost, ({ api }) => maskedNamesBody(api));
