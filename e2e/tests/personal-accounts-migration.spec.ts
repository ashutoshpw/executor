import { expect, layer } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { randomUUID } from "node:crypto";
import { scenarios } from "../test-plan.ts";
import { Actors } from "../support/actors.ts";
import { Api, body, type Session } from "../support/api.ts";
import { accountLinks, connectionsPath, unlinkAccount } from "../support/app-accounts.ts";
import { appsManifest } from "../support/apps-release.ts";
import { HostedLive, withHostedCase } from "../support/case.ts";
import { App, Resource } from "../support/contracts.ts";
import { Evidence } from "../support/evidence.ts";
import { legacyStorage } from "../support/legacy-storage.ts";
import { serverControl } from "../support/server-control.ts";

const source = `import { defineApp, defineProvider, secrets, query, object, string, router } from "apps";
const service = defineProvider({ name: "Personal accounts upgrade", auth: {
  key: secrets({ label: "API key", fields: object({ token: string() }) })
} });
export default defineApp({ app: { accounts: { team: service } }, user: { accounts: { service: service.many() } } }, async (ctx) => ({
  tools: router({
    team: query({ input: object({}), output: string() }, async () => ctx.app.accounts.team.fields.token),
    mine: query({ input: object({}) }, async () => ctx.user.accounts.service.map((account) => account.fields.token)),
    file: query({ input: object({}) }, async () => ({
      handle: await ctx.blobs.create(new TextEncoder().encode("retained migration file"), { contentType: "text/plain" }),
    })),
  }),
}));`;

const importedSource = `import { defineApp, defineProvider, secrets, query, object, string, router } from "apps";
const provider = defineProvider({ name: "Personal accounts imported", auth: {
  key: secrets({ label: "API key", fields: object({ token: string() }) })
} });
export default defineApp({ app: { accounts: { workspace: provider.many() } }, user: { accounts: { service: provider.many() } } }, async ({ app, user }) => ({
  tools: router({
    tokens: query({ input: object({}) }, async () => [...app.accounts.workspace, ...(user?.accounts.service ?? []).filter((account) => !app.accounts.workspace.some((shared) => shared.id === account.id))].map((account) => account.fields.token)),
  }),
}));`;

const userOnlySource = `import { defineApp, defineProvider, secrets, query, object, string, router } from "apps";
const provider = defineProvider({ name: "Personal accounts imported", auth: {
  key: secrets({ label: "API key", fields: object({ token: string() }) })
} });
export default defineApp({ user: { accounts: { service: provider.many() } } }, async ({ user }) => ({
  tools: router({
    tokens: query({ input: object({}) }, async () => (user?.accounts.service ?? []).map((account) => account.fields.token)),
  }),
}));`;

const Viewer = Schema.Struct({ userId: Schema.String });
const Members = Schema.Struct({
  members: Schema.Array(Schema.Struct({ id: Schema.String, userId: Schema.String })),
});
const Group = Schema.Struct({ id: Schema.String, revision: Schema.String });
const FileResult = Schema.Struct({ handle: Schema.Struct({ id: Schema.String }) });
const FileList = Schema.Struct({ files: Schema.Array(Schema.Struct({ id: Schema.String })) });
const TaskSettings = Schema.Struct({
  recordArguments: Schema.Boolean,
  recordResponses: Schema.Boolean,
  retentionDays: Schema.Number,
  extraMaskedKeys: Schema.Array(Schema.String),
  available: Schema.Boolean,
});
const originalHostedLedger = [
  "baseline",
  "api_key_memberships",
  "upgrade_executor_apps",
  "data_steps",
  "upgrade_executor_apps",
  "upgrade_pinned_executor_apps",
  "require_connection_targets",
  "oauth_client_access",
  "app_account_links",
  "file_handles",
  "file_handle_listing",
  "task_insights",
  "task_insights_responses",
  "task_insights_default_on",
].map((name, index) => ({ migration_id: index + 1, name }));
const currentHostedLedger = [
  ...originalHostedLedger,
  { migration_id: 15, name: "personal_account_compatibility" },
  { migration_id: 16, name: "group_account_connections" },
  { migration_id: 17, name: "tool_call_log" },
  { migration_id: 18, name: "personal_accounts" },
];
const compatibilityHostedLedger = [
  ...originalHostedLedger,
  { migration_id: 15, name: "personal_account_compatibility" },
];
const originPartialReconciledHostedLedger = [
  ...originalHostedLedger,
  { migration_id: 15, name: "group_account_connections" },
  { migration_id: 16, name: "tool_call_log" },
  { migration_id: 18, name: "personal_account_compatibility" },
  { migration_id: 19, name: "personal_account_legacy_reconciliation" },
];
const originFullHostedLedger = [
  ...originalHostedLedger,
  { migration_id: 15, name: "group_account_connections" },
  { migration_id: 16, name: "tool_call_log" },
  { migration_id: 17, name: "personal_accounts" },
];
const originFullReconciledHostedLedger = [
  ...originFullHostedLedger,
  { migration_id: 18, name: "personal_account_compatibility" },
  { migration_id: 19, name: "personal_account_legacy_reconciliation" },
];

layer(HostedLive, { excludeTestServices: true })("Personal accounts migration", (it) => {
  it.effect(scenarios.personalAccountsMigration.title, (context) =>
    withHostedCase(
      context,
      Effect.gen(function* () {
        const actors = yield* Actors,
          api = yield* Api,
          evidence = yield* Evidence;
        const prefix = `/api/organizations/${actors.organization.id}`,
          suffix = randomUUID().slice(0, 8);
        const userId = (actor: Session) =>
          api
            .request(actor, "GET", "/api/viewer")
            .pipe(Effect.flatMap((response) => body(Viewer, response)))
            .pipe(Effect.map((viewer) => viewer.userId));
        const owner = yield* userId(actors.owner),
          admin = yield* userId(actors.admin),
          member = yield* userId(actors.member);

        const deployed = yield* api.request(actors.owner, "POST", `${prefix}/apps/deploy`, {
          name: `Personal accounts upgrade ${suffix}`,
          files: [{ path: "index.ts", content: source }, appsManifest],
        });
        expect(deployed.status, JSON.stringify(deployed.body)).toBe(200);
        const app = (yield* body(App, deployed)).id,
          path = `${prefix}/apps/${app}`;

        const teamStarted = yield* api.request(
          actors.owner,
          "POST",
          connectionsPath(path, "app", "team"),
          {},
        );
        expect(teamStarted.status, JSON.stringify(teamStarted.body)).toBe(200);
        const teamConnection = (yield* body(Resource, teamStarted)).id;
        const teamSubmitted = yield* api.request(
          actors.owner,
          "POST",
          `${prefix}/connections/${teamConnection}/submit`,
          {
            method: "key",
            label: `Temporary app team ${suffix}`,
            fields: { token: "temporary-app-team" },
          },
        );
        expect(teamSubmitted.status, JSON.stringify(teamSubmitted.body)).toBe(200);
        const temporaryTeamAccount = (yield* body(Resource, teamSubmitted)).id;
        const madeFile = yield* api.request(actors.owner, "POST", `${path}/tools/call`, {
          tool: "file",
          kind: "query",
          input: {},
        });
        expect(madeFile.status, JSON.stringify(madeFile.body)).toBe(200);
        const fileId = (yield* body(FileResult, madeFile)).handle.id;
        yield* unlinkAccount(actors.owner, path, "team", temporaryTeamAccount, "app");
        expect(
          (yield* api.request(actors.owner, "DELETE", `${prefix}/accounts/${temporaryTeamAccount}`))
            .status,
        ).toBe(200);
        const access = yield* body(
          Schema.Struct({ revision: Schema.String }),
          yield* api.request(actors.owner, "GET", `${path}/access`),
        );
        expect(
          (yield* api.request(actors.owner, "PATCH", `${path}/access`, {
            revision: access.revision,
            audience: { kind: "everyone" },
          })).status,
        ).toBe(200);
        const members = (yield* body(
          Members,
          yield* api.request(actors.owner, "GET", `${prefix}/groups`),
        )).members;
        const memberEntry = members.find((entry) => entry.userId === member);
        if (memberEntry === undefined) return yield* Effect.die("Synthetic member missing");
        const group = yield* body(
          Group,
          yield* api.request(actors.owner, "POST", `${prefix}/groups`, {
            name: `Shared account group ${suffix}`,
            description: "",
            memberIds: [memberEntry.id],
          }),
        );
        const start = (actor: Session) =>
          api
            .request(actor, "POST", connectionsPath(path, "user", "service"), {})
            .pipe(Effect.flatMap((started) => body(Resource, started)))
            .pipe(Effect.map((started) => started.id));
        const submit = (actor: Session, connection: string, token: string) =>
          api.request(actor, "POST", `${prefix}/connections/${connection}/submit`, {
            method: "key",
            label: `${token} ${suffix}`,
            fields: { token },
          });
        const connect = (actor: Session, token: string) =>
          Effect.gen(function* () {
            const saved = yield* submit(actor, yield* start(actor), token);
            expect(saved.status, JSON.stringify(saved.body)).toBe(200);
            return (yield* body(Resource, saved)).id;
          });

        const everyone = yield* connect(actors.admin, "synthetic-admin");
        const grouped = yield* connect(actors.member, "synthetic-member");
        const pendingEveryone = yield* start(actors.member);
        const pendingGroup = yield* start(actors.member);

        yield* Effect.addFinalizer(() =>
          serverControl("start").pipe(
            Effect.andThen(api.request(actors.owner, "DELETE", `${prefix}/files/${fileId}`)),
            Effect.andThen(api.request(actors.owner, "DELETE", path)),
            Effect.andThen(api.request(actors.admin, "DELETE", `${prefix}/accounts/${everyone}`)),
            Effect.andThen(api.request(actors.owner, "DELETE", `${prefix}/accounts/${grouped}`)),
            Effect.andThen(
              api.request(actors.owner, "DELETE", `${prefix}/groups/${group.id}`, {
                revision: group.revision,
              }),
            ),
            Effect.orDie,
          ),
        );

        const stored = [
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = ANY($1::text[]) ORDER BY account_id`,
            params: [`{${[everyone, grouped].join(",")}}`],
          },
          {
            sql: "SELECT account_id, group_id FROM hosted_account_groups WHERE account_id = $1",
            params: [grouped],
          },
          {
            sql: `SELECT requirement, subject, account FROM hosted_app_account_links WHERE app = $1
              ORDER BY requirement, subject NULLS FIRST, account`,
            params: [app],
          },
          {
            sql: `SELECT connection_id FROM hosted_connection_access
              WHERE connection_id = ANY($1::text[]) ORDER BY connection_id`,
            params: [`{${[pendingEveryone, pendingGroup].join(",")}}`],
          },
          { sql: "SELECT migration_id, name FROM private_hosted_migrations ORDER BY migration_id" },
          {
            sql: `SELECT record_arguments, record_responses, retention_days, extra_masked_keys
              FROM hosted_organization_task_settings WHERE organization_id = $1`,
            params: [actors.organization.id],
          },
          {
            sql: `SELECT id, state, content_type FROM hosted_file_handles WHERE id = $1`,
            params: [fileId],
          },
          {
            sql: `SELECT id FROM hosted_organization_setting_audit WHERE organization_id = $1`,
            params: [actors.organization.id],
          },
          {
            sql: `SELECT run, entry, account_id, outcome, reason, target, new_owner,
                row ->> 'subject' AS subject, row ->> 'group_id' AS group_id,
                row ->> 'connection_id' AS connection_id
              FROM hosted_personal_accounts_backup
              WHERE account_id = ANY($1::text[]) OR row ->> 'connection_id' = ANY($2::text[])`,
            params: [
              `{${[everyone, grouped].join(",")}}`,
              `{${[pendingEveryone, pendingGroup].join(",")}}`,
            ],
          },
        ] as const;

        const [removedStep, ...written] = yield* legacyStorage([
          {
            sql: "DELETE FROM private_hosted_migrations WHERE migration_id >= 15 RETURNING migration_id, name",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_account_compatibility ON hosted_account_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_group_compatibility ON hosted_account_groups",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_connection_compatibility ON hosted_connection_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_link_compatibility ON hosted_app_account_links",
          },

          {
            sql: `UPDATE hosted_account_access SET kind = 'shared', personal_user_id = NULL,
              audience = 'everyone' WHERE account_id = $1`,
            params: [everyone],
          },
          {
            sql: `INSERT INTO hosted_app_account_links (app, requirement, subject, account, linked_by)
              VALUES ($1, 'service', $2, $3, $2), ($1, 'team', NULL, $3, $2)`,
            params: [app, owner, everyone],
          },
          {
            sql: `UPDATE hosted_account_access SET kind = 'shared', personal_user_id = NULL,
              audience = 'groups', creator_id = NULL WHERE account_id = $1`,
            params: [grouped],
          },
          {
            sql: `INSERT INTO hosted_account_groups (organization_id, account_id, group_id)
              VALUES ($1, $2, $3)`,
            params: [actors.organization.id, grouped, group.id],
          },
          {
            sql: `UPDATE hosted_connection_access SET destination = $2::jsonb
              WHERE connection_id = $1`,
            params: [pendingEveryone, JSON.stringify({ kind: "shared" })],
          },
          {
            sql: `UPDATE hosted_connection_access SET destination = $2::jsonb
              WHERE connection_id = $1`,
            params: [
              pendingGroup,
              JSON.stringify({ kind: "shared", audience: { kind: "groups", groups: [group.id] } }),
            ],
          },
          {
            sql: `INSERT INTO hosted_organization_task_settings
              (organization_id, record_arguments, retention_days, extra_masked_keys)
              VALUES ($1, true, 7, '["migration-mask"]')`,
            params: [actors.organization.id],
          },
          {
            sql: `ALTER TABLE hosted_account_access
              ADD CONSTRAINT e2e_block_personal_account_cutover
              CHECK (kind = 'shared') NOT VALID`,
          },
          ...stored,
        ]);
        yield* Effect.addFinalizer(() =>
          legacyStorage([
            {
              sql: `ALTER TABLE hosted_account_access
                DROP CONSTRAINT IF EXISTS e2e_block_personal_account_cutover`,
            },
          ]).pipe(Effect.andThen(serverControl("start")), Effect.orDie),
        );
        expect(removedStep, "incoming steps are pending again").toEqual(
          expect.arrayContaining([
            { migration_id: 15, name: "personal_account_compatibility" },
            { migration_id: 16, name: "group_account_connections" },
            { migration_id: 17, name: "tool_call_log" },
            { migration_id: 18, name: "personal_accounts" },
          ]),
        );
        expect(removedStep).toHaveLength(4);
        const [
          before,
          beforeGroups,
          beforeLinks,
          beforePending,
          beforeJournal,
          beforeSettings,
          beforeFile,
          beforeAudit,
          beforeBackup,
        ] = written.slice(12);
        yield* evidence.json("before.json", {
          before,
          beforeGroups,
          beforeLinks,
          beforePending,
          beforeJournal,
          beforeSettings,
          beforeFile,
          beforeAudit,
        });
        expect(beforeJournal, "the real original fork journal remains immutable").toEqual(
          originalHostedLedger,
        );
        expect(beforeSettings, "the seeded setting has no explicit response choice").toEqual([
          {
            record_arguments: true,
            record_responses: true,
            retention_days: 7,
            extra_masked_keys: '["migration-mask"]',
          },
        ]);
        expect(beforeFile).toEqual([{ id: fileId, state: "complete", content_type: "text/plain" }]);
        expect(beforeAudit).toEqual([]);
        expect(beforeBackup, "nothing is recorded for these rows before the step").toEqual([]);
        expect(before).toEqual(
          [
            {
              account_id: everyone,
              kind: "shared",
              creator_id: admin,
              personal_user_id: null,
              audience: "everyone",
              revision: expect.any(String),
            },
            {
              account_id: grouped,
              kind: "shared",
              creator_id: null,
              personal_user_id: null,
              audience: "groups",
              revision: expect.any(String),
            },
          ].sort((a, b) => a.account_id.localeCompare(b.account_id)),
        );
        expect(beforeLinks).toHaveLength(4);
        expect(beforePending).toHaveLength(2);

        yield* serverControl("start", 500);
        const failed = yield* legacyStorage([
          ...stored,
          {
            sql: `ALTER TABLE hosted_account_access
              DROP CONSTRAINT IF EXISTS e2e_block_personal_account_cutover`,
          },
        ]);
        const [
          failedAccounts,
          failedGroups,
          failedLinks,
          failedPending,
          failedJournal,
          failedSettings,
          failedFile,
          failedAudit,
          failedBackup,
        ] = failed;
        expect(failedAccounts).toEqual(before);
        expect(failedGroups).toEqual(beforeGroups);
        expect(failedLinks).toEqual(beforeLinks);
        expect(failedPending).toEqual(beforePending);
        expect(failedJournal).toEqual(compatibilityHostedLedger);
        expect(failedSettings).toEqual(beforeSettings);
        expect(failedFile).toEqual(beforeFile);
        expect(failedAudit).toEqual(beforeAudit);
        expect(failedBackup).toEqual([]);

        yield* serverControl("start");

        const upgraded = Effect.gen(function* () {
          const [converted, groups, links, pending, journal, settings, file, audit, backup] =
            yield* legacyStorage(stored);
          yield* serverControl("start");
          yield* evidence.json("after.json", {
            converted,
            groups,
            links,
            pending,
            journal,
            settings,
            file,
            audit,
            backup,
          });

          expect(converted).toEqual(
            [
              {
                account_id: everyone,
                kind: "personal",
                creator_id: admin,
                personal_user_id: admin,
                audience: null,
                revision: expect.any(String),
              },
              {
                account_id: grouped,
                kind: "personal",
                creator_id: null,
                personal_user_id: owner,
                audience: null,
                revision: expect.any(String),
              },
            ].sort((a, b) => a.account_id.localeCompare(b.account_id)),
          );
          for (const row of converted ?? [])
            expect(row.revision, "a converted account has a new revision").not.toBe(
              before?.find((old) => old.account_id === row.account_id)?.revision,
            );
          expect(groups, "the account's group grants are gone").toEqual([]);

          expect(links).toEqual([
            { requirement: "service", subject: admin, account: everyone },
            { requirement: "team", subject: null, account: everyone },
          ]);
          expect(pending, "the pending shared sign-ins lost their access records").toEqual([]);
          expect(journal).toEqual(currentHostedLedger);
          expect(settings).toEqual(beforeSettings);
          expect(file).toEqual(beforeFile);
          expect(audit).toEqual(beforeAudit);
          const settingsView = yield* body(
            TaskSettings,
            yield* api.request(actors.owner, "GET", `${prefix}/task-insights-settings`),
          );
          expect(settingsView).toMatchObject({
            recordArguments: true,
            recordResponses: true,
            retentionDays: 7,
            extraMaskedKeys: ["migration-mask"],
            available: true,
          });
          const files = yield* body(
            FileList,
            yield* api.request(actors.owner, "GET", `${prefix}/files`),
          );
          expect(files.files.map((entry) => entry.id)).toContain(fileId);

          const entry = (fields: Record<string, unknown>) => ({
            run: expect.any(String),
            account_id: null,
            outcome: "deleted",
            reason: null,
            target: null,
            new_owner: null,
            subject: null,
            group_id: null,
            connection_id: null,
            ...fields,
          });
          const expected = [
            entry({
              entry: "account",
              account_id: everyone,
              outcome: "personal",
              new_owner: admin,
            }),
            entry({ entry: "account", account_id: grouped, outcome: "personal", new_owner: owner }),
            entry({
              entry: "user_link",
              account_id: everyone,
              reason: "plain_app_requirement",
              subject: owner,
            }),
            entry({ entry: "user_link", account_id: grouped, reason: "unusable", subject: member }),
            entry({ entry: "account_group", account_id: grouped, group_id: group.id }),
            entry({ entry: "connection_access", connection_id: pendingEveryone }),
            entry({ entry: "connection_access", connection_id: pendingGroup }),
          ];
          expect(backup).toHaveLength(expected.length);

          expect(backup).toEqual(expect.arrayContaining(expected));

          expect(new Set(backup?.map((row) => row.run)).size, "one run per migration step").toBe(2);

          for (const actor of [actors.owner, actors.admin, actors.member]) {
            const called = yield* api.request(actor, "POST", `${path}/tools/call`, {
              tool: "team",
              kind: "query",
              input: {},
            });
            expect(called.status, JSON.stringify(called.body)).toBe(200);
            expect(called.body).toBe("synthetic-admin");
          }

          const mine = (actor: Session) =>
            api.request(actor, "POST", `${path}/tools/call`, {
              tool: "mine",
              kind: "query",
              input: {},
            });
          const tokens = (actor: Session) =>
            Effect.gen(function* () {
              const called = yield* mine(actor);
              expect(called.status, JSON.stringify(called.body)).toBe(200);
              return called.body;
            });
          expect(yield* tokens(actors.admin)).toEqual(["synthetic-admin"]);
          expect(yield* tokens(actors.owner)).toEqual([]);
          expect(yield* tokens(actors.member)).toEqual([]);
          expect(yield* accountLinks(actors.member, path)).toEqual([]);
          expect(yield* accountLinks(actors.owner, path)).toEqual([]);

          const read = (actor: Session, account: string) =>
            api
              .request(actor, "GET", `${prefix}/accounts/${account}`)
              .pipe(Effect.map((response) => response.status));
          expect(yield* read(actors.admin, everyone)).toBe(200);
          expect(yield* read(actors.owner, everyone)).toBe(403);
          expect(yield* read(actors.member, everyone)).toBe(403);
          expect(yield* read(actors.owner, grouped)).toBe(200);
          expect(yield* read(actors.admin, grouped)).toBe(403);
          expect(yield* read(actors.member, grouped)).toBe(403);

          for (const connection of [pendingEveryone, pendingGroup]) {
            const refused = yield* submit(actors.member, connection, "synthetic-pending");
            expect(refused.status, JSON.stringify(refused.body)).toBe(403);
          }
        });
        yield* upgraded;
        const [kept] = yield* legacyStorage([
          { sql: "SELECT id FROM hosted_groups WHERE id = $1", params: [group.id] },
        ]);
        yield* serverControl("start");
        expect(kept, "the group itself stays").toEqual([{ id: group.id }]);

        yield* serverControl("start");
        yield* upgraded;

        const lateAccount = yield* connect(actors.admin, "synthetic-late");
        const latePending = yield* start(actors.admin);
        yield* Effect.addFinalizer(() =>
          serverControl("start").pipe(
            Effect.andThen(
              api.request(actors.admin, "DELETE", `${prefix}/accounts/${lateAccount}`),
            ),
            Effect.orDie,
          ),
        );
        const lateWrite = yield* legacyStorage([
          {
            sql: "DELETE FROM hosted_account_access WHERE account_id = $1",
            params: [lateAccount],
          },
          {
            sql: `INSERT INTO hosted_account_access
              (account_id, organization_id, creator_id, kind, audience)
              VALUES ($1, $2, $3, 'shared', 'everyone')`,
            params: [lateAccount, actors.organization.id, admin],
          },
          {
            sql: `INSERT INTO hosted_account_groups (organization_id, account_id, group_id)
              VALUES ($1, $2, $3)`,
            params: [actors.organization.id, lateAccount, group.id],
          },
          {
            sql: `DELETE FROM hosted_app_account_links
              WHERE app = $1 AND requirement = 'team' AND subject IS NULL`,
            params: [app],
          },
          {
            sql: `INSERT INTO hosted_app_account_links (app, requirement, subject, account, linked_by)
              VALUES ($1, 'team', NULL, $2, $3)`,
            params: [app, lateAccount, admin],
          },
          {
            sql: `INSERT INTO hosted_app_account_links (app, requirement, subject, account, linked_by)
              VALUES ($1, 'service', $2, $3, $2)`,
            params: [app, owner, lateAccount],
          },
          {
            sql: `UPDATE hosted_connection_access SET destination = $2::jsonb
              WHERE connection_id = $1`,
            params: [latePending, JSON.stringify({ kind: "shared" })],
          },
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience
              FROM hosted_account_access WHERE account_id = $1`,
            params: [lateAccount],
          },
          {
            sql: `SELECT account_id, group_id FROM hosted_account_groups WHERE account_id = $1`,
            params: [lateAccount],
          },
          {
            sql: `SELECT requirement, subject, account FROM hosted_app_account_links
              WHERE app = $1 AND account = $2 ORDER BY requirement, subject NULLS FIRST`,
            params: [app, lateAccount],
          },
          {
            sql: `SELECT destination FROM hosted_connection_access WHERE connection_id = $1`,
            params: [latePending],
          },
          {
            sql: `SELECT run, entry, account_id, outcome, reason, target, new_owner,
                row ->> 'subject' AS subject, row ->> 'group_id' AS group_id,
                row ->> 'connection_id' AS connection_id
              FROM hosted_personal_accounts_backup
              WHERE account_id = $1 OR row ->> 'connection_id' = $2 ORDER BY id`,
            params: [lateAccount, latePending],
          },
        ]);
        const [lateAccess, lateGroups, lateLinks, lateConnection, lateBackup] = lateWrite.slice(7);
        yield* serverControl("start");
        expect(lateAccess).toEqual([
          {
            account_id: lateAccount,
            kind: "personal",
            creator_id: admin,
            personal_user_id: admin,
            audience: null,
          },
        ]);
        expect(lateGroups).toEqual([]);
        expect(lateLinks).toEqual([
          { requirement: "service", subject: admin, account: lateAccount },
          { requirement: "team", subject: null, account: lateAccount },
        ]);
        expect(lateConnection).toEqual([{ destination: { kind: "personal" } }]);
        expect(lateBackup).toHaveLength(4);
        expect(lateBackup).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              entry: "account",
              account_id: lateAccount,
              outcome: "personal",
              new_owner: admin,
            }),
            expect.objectContaining({
              entry: "account_group",
              account_id: lateAccount,
              outcome: "deleted",
              group_id: group.id,
            }),
            expect.objectContaining({
              entry: "user_link",
              account_id: lateAccount,
              outcome: "deleted",
              reason: "plain_app_requirement",
              subject: owner,
            }),
            expect.objectContaining({
              entry: "connection_access",
              outcome: "converted",
              connection_id: latePending,
            }),
          ]),
        );
        for (const actor of [actors.owner, actors.admin, actors.member]) {
          const called = yield* api.request(actor, "POST", `${path}/tools/call`, {
            tool: "team",
            kind: "query",
            input: {},
          });
          expect(called.status, JSON.stringify(called.body)).toBe(200);
          expect(called.body).toBe("synthetic-late");
        }
        const lateTokens = (actor: Session) =>
          Effect.gen(function* () {
            const called = yield* api.request(actor, "POST", `${path}/tools/call`, {
              tool: "mine",
              kind: "query",
              input: {},
            });
            expect(called.status, JSON.stringify(called.body)).toBe(200);
            return called.body;
          });
        expect(yield* lateTokens(actors.admin)).toContain("synthetic-late");
        expect(yield* lateTokens(actors.owner)).toEqual([]);
        expect(yield* lateTokens(actors.member)).toEqual([]);
        expect(yield* accountLinks(actors.owner, path)).toEqual([]);
        const lateConnected = yield* submit(actors.admin, latePending, "synthetic-late-pending");
        expect(lateConnected.status, JSON.stringify(lateConnected.body)).toBe(200);
      }),
    ),
  );

  it.effect(scenarios.personalAccountsOriginPartialMigration.title, (context) =>
    withHostedCase(
      context,
      Effect.gen(function* () {
        const actors = yield* Actors,
          api = yield* Api,
          evidence = yield* Evidence;
        const prefix = `/api/organizations/${actors.organization.id}`,
          suffix = randomUUID().slice(0, 8);
        const deployed = yield* api.request(actors.owner, "POST", `${prefix}/apps/deploy`, {
          name: `Origin partial migration ${suffix}`,
          files: [{ path: "index.ts", content: userOnlySource }, appsManifest],
        });
        expect(deployed.status, JSON.stringify(deployed.body)).toBe(200);
        const app = (yield* body(App, deployed)).id,
          path = `${prefix}/apps/${app}`;
        const started = yield* api.request(
          actors.owner,
          "POST",
          connectionsPath(path, "user", "service"),
          {},
        );
        expect(started.status, JSON.stringify(started.body)).toBe(200);
        const connection = (yield* body(Resource, started)).id;
        const submitted = yield* api.request(
          actors.owner,
          "POST",
          `${prefix}/connections/${connection}/submit`,
          {
            method: "key",
            label: `origin-partial ${suffix}`,
            fields: { token: "origin-partial" },
          },
        );
        expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
        const account = (yield* body(Resource, submitted)).id;
        yield* Effect.addFinalizer(() =>
          serverControl("start").pipe(
            Effect.andThen(api.request(actors.owner, "DELETE", path)),
            Effect.andThen(api.request(actors.owner, "DELETE", `${prefix}/accounts/${account}`)),
            Effect.orDie,
          ),
        );

        const seeded = yield* legacyStorage([
          {
            sql: "DELETE FROM private_hosted_migrations WHERE migration_id >= 15 RETURNING migration_id, name",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_account_compatibility ON hosted_account_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_group_compatibility ON hosted_account_groups",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_connection_compatibility ON hosted_connection_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_link_compatibility ON hosted_app_account_links",
          },
          {
            sql: `UPDATE hosted_account_access SET kind = 'shared', personal_user_id = NULL,
              audience = 'everyone' WHERE account_id = $1`,
            params: [account],
          },
          {
            sql: "INSERT INTO private_hosted_migrations (migration_id, name) VALUES (15, 'group_account_connections')",
          },
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [account],
          },
          { sql: "SELECT migration_id, name FROM private_hosted_migrations ORDER BY migration_id" },
        ]);
        const [removed, beforeAccess, beforeJournal] = [seeded[0], seeded.at(-2), seeded.at(-1)];
        expect(removed?.map((row) => Number(row.migration_id))).toEqual([15, 16, 17, 18]);
        expect(beforeJournal).toEqual([
          ...originalHostedLedger,
          { migration_id: 15, name: "group_account_connections" },
        ]);
        expect(beforeAccess).toEqual([
          expect.objectContaining({
            account_id: account,
            kind: "shared",
            personal_user_id: null,
            audience: "everyone",
          }),
        ]);
        yield* evidence.json("origin-partial-before.json", { beforeAccess, beforeJournal });

        yield* serverControl("start");
        const [afterAccess, journal, backup] = yield* legacyStorage([
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [account],
          },
          { sql: "SELECT migration_id, name FROM private_hosted_migrations ORDER BY migration_id" },
          {
            sql: `SELECT account_id, outcome, new_owner FROM hosted_personal_accounts_backup
              WHERE account_id = $1 AND entry = 'account' ORDER BY id`,
            params: [account],
          },
        ]);
        yield* evidence.json("origin-partial-after.json", { afterAccess, journal, backup });
        expect(journal).toEqual(originPartialReconciledHostedLedger);
        expect(afterAccess).toEqual([
          expect.objectContaining({
            account_id: account,
            kind: "personal",
            personal_user_id: expect.any(String),
            audience: null,
          }),
        ]);
        expect(afterAccess?.[0]?.revision).not.toBe(beforeAccess?.[0]?.revision);
        expect(backup).toEqual([
          expect.objectContaining({
            account_id: account,
            outcome: "personal",
            new_owner: expect.any(String),
          }),
        ]);

        yield* serverControl("start");
        expect(
          (yield* api.request(actors.owner, "GET", `${prefix}/accounts/${account}`)).status,
        ).toBe(200);
        expect(
          (yield* api.request(actors.admin, "GET", `${prefix}/accounts/${account}`)).status,
        ).toBe(403);
      }),
    ),
  );

  it.effect(scenarios.personalAccountsOriginCompleteMigration.title, (context) =>
    withHostedCase(
      context,
      Effect.gen(function* () {
        const actors = yield* Actors,
          api = yield* Api,
          evidence = yield* Evidence;
        const prefix = `/api/organizations/${actors.organization.id}`,
          suffix = randomUUID().slice(0, 8);
        const deployed = yield* api.request(actors.owner, "POST", `${prefix}/apps/deploy`, {
          name: `Origin complete migration ${suffix}`,
          files: [{ path: "index.ts", content: userOnlySource }, appsManifest],
        });
        expect(deployed.status, JSON.stringify(deployed.body)).toBe(200);
        const app = (yield* body(App, deployed)).id,
          path = `${prefix}/apps/${app}`;
        const access = yield* body(
          Schema.Struct({ revision: Schema.String }),
          yield* api.request(actors.owner, "GET", `${path}/access`),
        );
        expect(
          (yield* api.request(actors.owner, "PATCH", `${path}/access`, {
            revision: access.revision,
            audience: { kind: "everyone" },
          })).status,
        ).toBe(200);
        const createAccount = (actor: Session, token: string) =>
          Effect.gen(function* () {
            const started = yield* api.request(
              actor,
              "POST",
              connectionsPath(path, "user", "service"),
              {},
            );
            expect(started.status, JSON.stringify(started.body)).toBe(200);
            const connection = (yield* body(Resource, started)).id;
            const submitted = yield* api.request(
              actor,
              "POST",
              `${prefix}/connections/${connection}/submit`,
              { method: "key", label: `${token} ${suffix}`, fields: { token } },
            );
            expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
            return (yield* body(Resource, submitted)).id;
          });
        const stable = yield* createAccount(actors.owner, "origin-stable"),
          late = yield* createAccount(actors.admin, "origin-late");
        yield* Effect.addFinalizer(() =>
          serverControl("start").pipe(
            Effect.andThen(api.request(actors.owner, "DELETE", path)),
            Effect.andThen(api.request(actors.owner, "DELETE", `${prefix}/accounts/${stable}`)),
            Effect.andThen(api.request(actors.admin, "DELETE", `${prefix}/accounts/${late}`)),
            Effect.orDie,
          ),
        );

        const seeded = yield* legacyStorage([
          {
            sql: "DELETE FROM private_hosted_migrations WHERE migration_id >= 15 RETURNING migration_id, name",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_account_compatibility ON hosted_account_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_group_compatibility ON hosted_account_groups",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_connection_compatibility ON hosted_connection_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_link_compatibility ON hosted_app_account_links",
          },
          {
            sql: `UPDATE hosted_account_access SET kind = 'shared', personal_user_id = NULL,
              audience = 'everyone' WHERE account_id = $1`,
            params: [late],
          },
          {
            sql: "INSERT INTO private_hosted_migrations (migration_id, name) VALUES (15, 'group_account_connections'), (16, 'tool_call_log'), (17, 'personal_accounts')",
          },
          {
            sql: `INSERT INTO hosted_personal_accounts_backup
              (run, entry, account_id, outcome, new_owner, row)
              SELECT 'origin-full-migration-fixture', 'account', p.account_id, 'personal',
                p.personal_user_id, to_jsonb(p)
              FROM hosted_account_access p WHERE p.account_id = $1`,
            params: [stable],
          },
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [stable],
          },
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [late],
          },
          { sql: "SELECT migration_id, name FROM private_hosted_migrations ORDER BY migration_id" },
        ]);
        const [removed, beforeStable, beforeLate, beforeJournal] = [
          seeded[0],
          seeded.at(-3),
          seeded.at(-2),
          seeded.at(-1),
        ];
        expect(removed?.map((row) => Number(row.migration_id))).toEqual([15, 16, 17, 18]);
        expect(beforeJournal).toEqual(originFullHostedLedger);
        expect(beforeStable).toEqual([
          expect.objectContaining({ account_id: stable, kind: "personal" }),
        ]);
        expect(beforeLate).toEqual([
          expect.objectContaining({
            account_id: late,
            kind: "shared",
            personal_user_id: null,
            audience: "everyone",
          }),
        ]);
        yield* evidence.json("origin-complete-before.json", {
          beforeStable,
          beforeLate,
          beforeJournal,
        });

        yield* serverControl("start");
        const [afterStable, afterLate, journal, backup] = yield* legacyStorage([
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [stable],
          },
          {
            sql: `SELECT account_id, kind, creator_id, personal_user_id, audience, revision
              FROM hosted_account_access WHERE account_id = $1`,
            params: [late],
          },
          { sql: "SELECT migration_id, name FROM private_hosted_migrations ORDER BY migration_id" },
          {
            sql: `SELECT run, entry, account_id, outcome, new_owner
              FROM hosted_personal_accounts_backup WHERE account_id = ANY($1::text[])
                AND entry = 'account' ORDER BY account_id, run`,
            params: [`{${[stable, late].join(",")}}`],
          },
        ]);
        yield* evidence.json("origin-complete-after.json", {
          afterStable,
          afterLate,
          journal,
          backup,
        });
        expect(journal).toEqual(originFullReconciledHostedLedger);
        expect(afterStable).toEqual(beforeStable);
        expect(afterLate).toEqual([
          expect.objectContaining({
            account_id: late,
            kind: "personal",
            personal_user_id: expect.any(String),
            audience: null,
          }),
        ]);
        expect(afterLate?.[0]?.revision).not.toBe(beforeLate?.[0]?.revision);
        expect(backup).toHaveLength(2);
        expect(backup).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              run: "origin-full-migration-fixture",
              account_id: stable,
              outcome: "personal",
            }),
            expect.objectContaining({
              run: expect.any(String),
              account_id: late,
              outcome: "personal",
              new_owner: expect.any(String),
            }),
          ]),
        );

        yield* serverControl("start");
        expect(
          (yield* api.request(actors.owner, "GET", `${prefix}/accounts/${stable}`)).status,
        ).toBe(200);
        expect((yield* api.request(actors.admin, "GET", `${prefix}/accounts/${late}`)).status).toBe(
          200,
        );
        expect((yield* api.request(actors.owner, "GET", `${prefix}/accounts/${late}`)).status).toBe(
          403,
        );

        const pending = yield* api.request(
          actors.member,
          "POST",
          connectionsPath(path, "user", "service"),
          {},
        );
        expect(pending.status, JSON.stringify(pending.body)).toBe(200);
        const pendingId = (yield* body(Resource, pending)).id;
        const legacyWrite = yield* legacyStorage([
          {
            sql: `UPDATE hosted_connection_access SET destination = '{"kind":"shared"}'::jsonb
              WHERE connection_id = $1`,
            params: [pendingId],
          },
          {
            sql: `SELECT destination ->> 'kind' AS kind FROM hosted_connection_access
              WHERE connection_id = $1`,
            params: [pendingId],
          },
        ]);
        const connectionAfterLegacyWrite = legacyWrite.at(-1);
        expect(connectionAfterLegacyWrite).toEqual([{ kind: "personal" }]);
        yield* evidence.json("origin-complete-legacy-write.json", {
          connectionAfterLegacyWrite,
        });
        yield* serverControl("start");
      }),
    ),
  );

  it.effect(scenarios.personalAccountsAppLinkConversion.title, (context) =>
    withHostedCase(
      context,
      Effect.gen(function* () {
        const actors = yield* Actors,
          api = yield* Api,
          evidence = yield* Evidence;
        const prefix = `/api/organizations/${actors.organization.id}`,
          suffix = randomUUID().slice(0, 8);
        const userId = (actor: Session) =>
          api
            .request(actor, "GET", "/api/viewer")
            .pipe(Effect.flatMap((response) => body(Viewer, response)))
            .pipe(Effect.map((viewer) => viewer.userId));
        const owner = yield* userId(actors.owner),
          admin = yield* userId(actors.admin),
          member = yield* userId(actors.member);

        const deploy = (name: string, content: string) =>
          Effect.gen(function* () {
            const deployed = yield* api.request(actors.owner, "POST", `${prefix}/apps/deploy`, {
              name: `${name} ${suffix}`,
              files: [{ path: "index.ts", content }, appsManifest],
            });
            expect(deployed.status, JSON.stringify(deployed.body)).toBe(200);
            const app = (yield* body(App, deployed)).id;
            const path = `${prefix}/apps/${app}`;
            const access = yield* body(
              Schema.Struct({ revision: Schema.String }),
              yield* api.request(actors.owner, "GET", `${path}/access`),
            );
            expect(
              (yield* api.request(actors.owner, "PATCH", `${path}/access`, {
                revision: access.revision,
                audience: { kind: "everyone" },
              })).status,
            ).toBe(200);
            return { app, path };
          });
        const imported = yield* deploy("Imported app", importedSource);
        const userOnly = yield* deploy("User accounts app", userOnlySource);
        const connect = (
          actor: Session,
          scope: "app" | "user",
          requirement: string,
          token: string,
        ) =>
          Effect.gen(function* () {
            const started = yield* api.request(
              actor,
              "POST",
              connectionsPath(imported.path, scope, requirement),
              {},
            );
            const connection = (yield* body(Resource, started)).id;
            const saved = yield* api.request(
              actor,
              "POST",
              `${prefix}/connections/${connection}/submit`,
              { method: "key", label: `${token} ${suffix}`, fields: { token } },
            );
            expect(saved.status, JSON.stringify(saved.body)).toBe(200);
            return (yield* body(Resource, saved)).id;
          });
        const linked = yield* connect(actors.admin, "user", "service", "synthetic-one");
        const covered = yield* connect(actors.owner, "app", "workspace", "synthetic-two");

        yield* Effect.addFinalizer(() =>
          serverControl("start").pipe(
            Effect.andThen(api.request(actors.owner, "DELETE", imported.path)),
            Effect.andThen(api.request(actors.owner, "DELETE", userOnly.path)),
            Effect.andThen(api.request(actors.admin, "DELETE", `${prefix}/accounts/${linked}`)),
            Effect.andThen(api.request(actors.owner, "DELETE", `${prefix}/accounts/${covered}`)),
            Effect.orDie,
          ),
        );

        const accountIds = `{${[linked, covered].join(",")}}`;
        const stored = [
          {
            sql: `SELECT app, requirement, subject, account, linked_by FROM hosted_app_account_links
              WHERE account = ANY($1::text[])
              ORDER BY app = $2 DESC, requirement, subject NULLS FIRST, created_at, account`,
            params: [accountIds, imported.app],
          },
          {
            sql: `SELECT app, account, actor, revision FROM executor_webhook_sources
              WHERE account = ANY($1::text[]) ORDER BY account = $2 DESC, app`,
            params: [accountIds, linked],
          },
          {
            sql: `SELECT run, entry, account_id, outcome, reason, target, new_owner,
                row ->> 'app' AS app, row ->> 'requirement' AS requirement,
                row ->> 'subject' AS subject, row ->> 'linked_by' AS linked_by,
                row ->> 'actor' AS actor
              FROM hosted_personal_accounts_backup WHERE account_id = ANY($1::text[])`,
            params: [accountIds],
          },
        ] as const;

        const [removedStep, , , , , , , ...written] = yield* legacyStorage([
          {
            sql: "DELETE FROM private_hosted_migrations WHERE migration_id >= 15 RETURNING migration_id, name",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_account_compatibility ON hosted_account_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_group_compatibility ON hosted_account_groups",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_connection_compatibility ON hosted_connection_access",
          },
          {
            sql: "DROP TRIGGER IF EXISTS executor_hosted_personal_link_compatibility ON hosted_app_account_links",
          },
          {
            sql: `UPDATE hosted_account_access SET kind = 'shared', personal_user_id = NULL,
              audience = 'everyone' WHERE account_id = ANY($1::text[])`,
            params: [accountIds],
          },
          {
            sql: `INSERT INTO hosted_app_account_links (app, requirement, subject, account, linked_by)
              VALUES ($1, 'service', $3, $4, $3), ($2, 'service', $3, $4, $3),
                ($1, 'service', $5, $6, $5)`,
            params: [imported.app, userOnly.app, member, linked, admin, covered],
          },
          ...stored,
        ]);
        expect(removedStep, "incoming steps are pending again").toEqual(
          expect.arrayContaining([
            { migration_id: 15, name: "personal_account_compatibility" },
            { migration_id: 16, name: "group_account_connections" },
            { migration_id: 17, name: "tool_call_log" },
            { migration_id: 18, name: "personal_accounts" },
          ]),
        );
        expect(removedStep).toHaveLength(4);
        const [beforeLinks, beforeSources, beforeBackup] = written;
        yield* evidence.json("before.json", { beforeLinks, beforeSources, beforeBackup });
        const userLink = (app: string, subject: string, account: string) => ({
          app,
          requirement: "service",
          subject,
          account,
          linked_by: subject,
        });
        const beforeExpected = [
          userLink(imported.app, admin, linked),
          userLink(imported.app, member, linked),
          userLink(imported.app, admin, covered),
          userLink(userOnly.app, member, linked),
          {
            app: imported.app,
            requirement: "workspace",
            subject: null,
            account: covered,
            linked_by: owner,
          },
        ];
        expect(beforeLinks).toHaveLength(beforeExpected.length);
        expect(beforeLinks).toEqual(expect.arrayContaining(beforeExpected));
        expect(beforeSources).toEqual([
          { app: imported.app, account: linked, actor: admin, revision: expect.any(Number) },
          { app: imported.app, account: covered, actor: null, revision: expect.any(Number) },
        ]);
        expect(beforeBackup).toEqual([]);

        yield* serverControl("start");

        const upgraded = Effect.gen(function* () {
          const [links, sources, backup] = yield* legacyStorage(stored);
          yield* serverControl("start");
          yield* evidence.json("after.json", { links, sources, backup });

          expect(links).toEqual([
            {
              app: imported.app,
              requirement: "service",
              subject: admin,
              account: linked,
              linked_by: admin,
            },
            {
              app: imported.app,
              requirement: "workspace",
              subject: null,
              account: covered,
              linked_by: owner,
            },
            {
              app: imported.app,
              requirement: "workspace",
              subject: null,
              account: linked,
              linked_by: member,
            },
          ]);

          expect(sources).toEqual([
            { app: imported.app, account: linked, actor: null, revision: expect.any(Number) },
            beforeSources?.[1],
          ]);
          expect(Number(sources?.[0]?.revision)).toBeGreaterThan(
            Number(beforeSources?.[0]?.revision),
          );

          const entry = (fields: Record<string, unknown>) => ({
            run: expect.any(String),
            account_id: null,
            outcome: "deleted",
            reason: null,
            target: null,
            new_owner: null,
            app: null,
            requirement: null,
            subject: null,
            linked_by: null,
            actor: null,
            ...fields,
          });
          const expected = [
            entry({ entry: "account", account_id: linked, outcome: "personal", new_owner: admin }),
            entry({ entry: "account", account_id: covered, outcome: "personal", new_owner: owner }),
            entry({
              entry: "user_link",
              account_id: linked,
              outcome: "converted",
              target: "workspace",
              app: imported.app,
              requirement: "service",
              subject: member,
              linked_by: member,
            }),
            entry({
              entry: "user_link",
              account_id: linked,
              reason: "no_app_requirement",
              app: userOnly.app,
              requirement: "service",
              subject: member,
              linked_by: member,
            }),
            entry({
              entry: "user_link",
              account_id: covered,
              outcome: "covered",
              target: "workspace",
              app: imported.app,
              requirement: "service",
              subject: admin,
              linked_by: admin,
            }),
            entry({
              entry: "app_link",
              account_id: linked,
              outcome: "inserted",
              target: "workspace",
              app: imported.app,
              requirement: "workspace",
              linked_by: member,
            }),
            entry({
              entry: "webhook_source",
              account_id: linked,
              outcome: "relinked",
              app: imported.app,
              actor: admin,
            }),
          ];
          expect(backup).toHaveLength(expected.length);
          expect(backup).toEqual(expect.arrayContaining(expected));
          expect(new Set(backup?.map((row) => row.run)).size, "one run").toBe(1);

          const tokens = (actor: Session, path: string) =>
            Effect.gen(function* () {
              const called = yield* api.request(actor, "POST", `${path}/tools/call`, {
                tool: "tokens",
                kind: "query",
                input: {},
              });
              expect(called.status, JSON.stringify(called.body)).toBe(200);
              return called.body;
            });
          for (const actor of [actors.member, actors.admin, actors.owner])
            expect(yield* tokens(actor, imported.path)).toEqual(["synthetic-two", "synthetic-one"]);
          expect(yield* tokens(actors.member, userOnly.path)).toEqual([]);
          expect(yield* accountLinks(actors.owner, imported.path, "app")).toEqual([
            ["workspace", covered],
            ["workspace", linked],
          ]);
          expect(yield* accountLinks(actors.member, imported.path)).toEqual([]);
          expect(yield* accountLinks(actors.member, userOnly.path)).toEqual([]);
        });
        yield* upgraded;

        yield* serverControl("start");
        yield* upgraded;
      }),
    ),
  );
});
