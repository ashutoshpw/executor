/** Every saved account becomes one member's own; app links give one credential to everyone. */
import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";

/** Shared accounts of an organization with no member left, which no member can own. */
export class SharedAccountsWithoutMember extends Schema.TaggedError<SharedAccountsWithoutMember>()(
  "SharedAccountsWithoutMember",
  { accounts: Schema.Number },
) {
  override get message() {
    return `${this.accounts} shared accounts belong to organizations with no members, so no member can own them.`;
  }
}

/**
 * The member each shared account goes to: its creator while they are a member of its
 * organization, else the organization's oldest owner, else its oldest admin, else its oldest
 * member. Null when the organization has no member.
 */
const newOwners = `select p.account_id, coalesce(
    (select m."userId" from member m
      where m."organizationId" = p.organization_id and m."userId" = p.creator_id),
    (select m."userId" from member m where m."organizationId" = p.organization_id
      order by m.role = 'owner' desc, m.role = 'admin' desc, m."createdAt", m.id limit 1)
  ) as owner
  from hosted_account_access p
  where p.kind = 'shared'`;

/**
 * What happens to each user link of a shared account that is not its new owner's, read while the
 * accounts are still shared. A link becomes an app link (`converted`, or `covered` when that app
 * link already exists) only when all of these hold:
 *
 * - It serves the member's calls now, by the running server's rule for shared accounts: the
 *   member is in the account's organization, the account is the app owner's, it is shared with
 *   everyone, and its requirement is a user requirement of the app's active version for the
 *   account's provider. A group-shared account already serves nobody's user links.
 * - The active version declares exactly one app requirement for that provider, and it is many().
 *   `appLink` checks the same requirement fields (`addLink`), so the app link is one an editor
 *   could make. A plain app requirement is left alone: linking would replace its account for every
 *   caller, and several members' links could not all fill it.
 *
 * Otherwise it is `deleted`, with the first reason that applied.
 */
const userLinkPlan = `select l.app, l.requirement, l.subject, l.account, l.linked_by, l.created_at,
    to_jsonb(l) as row,
    case
      when not usable then 'unusable'
      when required is null then 'no_version'
      when jsonb_typeof(required -> l.requirement) is distinct from 'object'
        or coalesce(required -> l.requirement ->> 'scope', 'user') <> 'user'
        or required -> l.requirement ->> 'provider' is distinct from a.provider then 'not_required'
      when candidates.app_requirements = 0 then 'no_app_requirement'
      when candidates.many = 0 then 'plain_app_requirement'
      when candidates.many > 1 then 'ambiguous'
    end as reason,
    candidates.target
  from hosted_app_account_links l
  join (${newOwners}) o on o.account_id = l.account
  join hosted_account_access p on p.account_id = l.account
  join executor_accounts a on a.id = l.account
  join executor_apps app on app.id = l.app
  left join executor_deployments d on d.id = app.active_deployment
  cross join lateral (select
      case when jsonb_typeof(d.requirements::jsonb -> 'accounts') = 'object'
        then d.requirements::jsonb -> 'accounts' end as required,
      a.owner = app.owner and a.owner = 'organization:' || p.organization_id
        and p.audience = 'everyone'
        and exists (select 1 from member m
          where m."organizationId" = p.organization_id and m."userId" = l.subject) as usable
    ) version
  cross join lateral (select count(*) as app_requirements,
      count(*) filter (where r.value ->> 'cardinality' = 'many') as many,
      min(r.key) filter (where r.value ->> 'cardinality' = 'many') as target
    from jsonb_each(coalesce(version.required, '{}'::jsonb)) r
    where jsonb_typeof(r.value) = 'object' and r.value ->> 'scope' = 'app'
      and r.value ->> 'provider' = a.provider) candidates
  where l.subject is not null and l.subject <> o.owner`;

const Run = Schema.Tuple([Schema.Struct({ run: Schema.String })]);

/**
 * Hosted step 15. Installs a write-through bridge before the shared-account conversion. Its
 * trigger DDL commits separately, so its table locks end before the bulk backfill starts.
 */
export const migratePersonalAccountCompatibility = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;

  // The bridge records every late write in the same append-only backup table as the backfill.
  yield* sql`create table if not exists hosted_personal_accounts_backup (
    id bigint generated always as identity primary key,
    run text not null,
    entry text not null check (entry in
      ('account', 'user_link', 'app_link', 'webhook_source', 'account_group', 'connection_access')),
    account_id text,
    outcome text not null,
    reason text,
    target text,
    new_owner text,
    row jsonb not null,
    recorded_at timestamp with time zone not null default now()
  )`;
  yield* sql`create index if not exists hosted_personal_accounts_backup_run
    on hosted_personal_accounts_backup (run, entry)`;
  yield* sql`create or replace function executor_hosted_personal_account_compatibility()
    returns trigger language plpgsql as $executor$
    declare
      selected_owner text;
      backup_run text;
      current_access hosted_account_access%rowtype;
      converted_link hosted_app_account_links%rowtype;
      original_access jsonb;
      account_provider text;
      account_owner text;
      app_owner text;
      requirements jsonb;
      link_reason text;
      link_target text;
      app_requirements integer;
      many_requirements integer;
      link_outcome text;
    begin
      if tg_table_name = 'hosted_connection_access' then
        if new.destination ->> 'kind' = 'shared' then
          insert into hosted_personal_accounts_backup (run, entry, outcome, row)
          values (gen_random_uuid()::text, 'connection_access', 'converted', to_jsonb(new));
          new.destination := '{"kind":"personal"}'::jsonb;
        end if;
        return new;
      end if;

      if tg_table_name = 'hosted_app_account_links' then
        if new.subject is null then return new; end if;
        select b.run, b.new_owner, b.row into backup_run, selected_owner, original_access
          from hosted_personal_accounts_backup b
          where b.entry = 'account' and b.outcome = 'personal'
            and b.account_id = new.account
          order by b.id desc limit 1;
        if not found or new.subject = selected_owner then return new; end if;

        select a.provider, a.owner, app.owner,
          case when jsonb_typeof(d.requirements::jsonb -> 'accounts') = 'object'
            then d.requirements::jsonb -> 'accounts' end
          into account_provider, account_owner, app_owner, requirements
          from executor_accounts a
          left join executor_apps app on app.id = new.app
          left join executor_deployments d on d.id = app.active_deployment
          where a.id = new.account;

        if original_access ->> 'kind' is distinct from 'shared'
          or original_access ->> 'audience' is distinct from 'everyone'
          or account_owner is distinct from ('organization:' || (original_access ->> 'organization_id'))
          or app_owner is distinct from ('organization:' || (original_access ->> 'organization_id'))
          or not exists (select 1 from member m
            where m."organizationId" = original_access ->> 'organization_id'
              and m."userId" = new.subject) then
          link_reason := 'unusable';
        elsif requirements is null then
          link_reason := 'no_version';
        elsif jsonb_typeof(requirements -> new.requirement) is distinct from 'object'
          or coalesce(requirements -> new.requirement ->> 'scope', 'user') <> 'user'
          or requirements -> new.requirement ->> 'provider' is distinct from account_provider then
          link_reason := 'not_required';
        else
          select count(*)::int,
            count(*) filter (where r.value ->> 'cardinality' = 'many')::int,
            min(r.key) filter (where r.value ->> 'cardinality' = 'many')
            into app_requirements, many_requirements, link_target
            from jsonb_each(coalesce(requirements, '{}'::jsonb)) r
            where jsonb_typeof(r.value) = 'object'
              and r.value ->> 'scope' = 'app'
              and r.value ->> 'provider' = account_provider;
          if app_requirements = 0 then link_reason := 'no_app_requirement';
          elsif many_requirements = 0 then link_reason := 'plain_app_requirement';
          elsif many_requirements > 1 then link_reason := 'ambiguous';
          end if;
        end if;

        if link_reason is null then
          insert into hosted_app_account_links
            (app, requirement, subject, account, linked_by, created_at)
          values (new.app, link_target, null, new.account, new.linked_by, clock_timestamp())
          on conflict (app, requirement, account) where subject is null do nothing
          returning * into converted_link;
          link_outcome := case when found then 'converted' else 'covered' end;
        else
          link_outcome := 'deleted';
        end if;
        insert into hosted_personal_accounts_backup
          (run, entry, account_id, outcome, reason, target, row)
        values (backup_run, 'user_link', new.account, link_outcome, link_reason,
          case when link_reason is null then link_target end, to_jsonb(new));
        if link_reason is not null or link_outcome = 'covered' then return null; end if;

        insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, target, row)
        values (backup_run, 'app_link', new.account, 'inserted', link_target,
          to_jsonb(converted_link));
        insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, row)
        select backup_run, 'webhook_source', s.account, 'relinked', jsonb_build_object(
          'id', s.id, 'app', s.app, 'account', s.account, 'actor', s.actor,
          'status', s.status, 'revision', s.revision)
          from executor_webhook_sources s where s.app = new.app and s.account = new.account;
        update executor_webhook_sources s
          set actor = null, accounts = '{}', status = 'pending', failure = null, retries = 0,
            revision = s.revision + 1
          where s.app = new.app and s.account = new.account;
        with created as (
          insert into executor_webhook_sources (id, app, owner, account, actor, accounts, config,
            revision, status, failure, reconciled_deployment, lease, lease_until, created_at, retries)
          select 'src_' || gen_random_uuid()::text, new.app, app.owner, new.account, null, '{}',
            '{}', 1, 'pending', null, null, null, to_timestamp(0), now(), 0
            from executor_apps app where app.id = new.app
          on conflict (app, account) do nothing
          returning id, app, account
        )
        insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, row)
        select backup_run, 'webhook_source', c.account, 'created',
          jsonb_build_object('id', c.id, 'app', c.app, 'account', c.account)
          from created c;
        return null;
      end if;

      if tg_table_name = 'hosted_account_groups' then
        select b.run into backup_run
          from hosted_personal_accounts_backup b
          where b.entry = 'account' and b.outcome = 'personal'
            and b.account_id = new.account_id
          order by b.id desc limit 1;
        if backup_run is not null then
          insert into hosted_personal_accounts_backup
            (run, entry, account_id, outcome, row)
          values (backup_run, 'account_group', new.account_id, 'deleted', to_jsonb(new));
          return null;
        end if;
        return new;
      end if;

      if new.kind is distinct from 'shared' then return new; end if;
      select p.* into current_access from hosted_account_access p
        where p.account_id = new.account_id;
      if not found then return new; end if;
      select coalesce(
        (select m."userId" from member m
          where m."organizationId" = current_access.organization_id
            and m."userId" = current_access.creator_id),
        (select m."userId" from member m
          where m."organizationId" = current_access.organization_id
          order by m.role = 'owner' desc, m.role = 'admin' desc, m."createdAt", m.id limit 1)
      ) into selected_owner;
      if selected_owner is null then
        raise exception 'A shared account has no organization member who can own it'
          using errcode = '23514';
      end if;

      backup_run := gen_random_uuid()::text;
      insert into hosted_personal_accounts_backup
        (run, entry, account_id, outcome, new_owner, row)
      values
        (backup_run, 'account', current_access.account_id, 'personal', selected_owner,
          to_jsonb(current_access));
      insert into hosted_personal_accounts_backup
        (run, entry, account_id, outcome, row)
      select backup_run, 'account_group', g.account_id, 'deleted', to_jsonb(g)
        from hosted_account_groups g where g.account_id = current_access.account_id;
      delete from hosted_account_groups where account_id = current_access.account_id;
      update hosted_account_access set kind = 'personal', personal_user_id = selected_owner,
        audience = null, revision = gen_random_uuid()::text
        where account_id = current_access.account_id and kind = 'shared';
      return new;
    end;
    $executor$`;
  yield* sql`drop trigger if exists executor_hosted_personal_account_compatibility
    on hosted_account_access`;
  yield* sql`create trigger executor_hosted_personal_account_compatibility
    after insert or update of kind on hosted_account_access
    for each row execute function executor_hosted_personal_account_compatibility()`;
  yield* sql`drop trigger if exists executor_hosted_personal_group_compatibility
    on hosted_account_groups`;
  yield* sql`create trigger executor_hosted_personal_group_compatibility
    before insert on hosted_account_groups
    for each row execute function executor_hosted_personal_account_compatibility()`;
  yield* sql`drop trigger if exists executor_hosted_personal_connection_compatibility
    on hosted_connection_access`;
  yield* sql`create trigger executor_hosted_personal_connection_compatibility
    before insert or update of destination on hosted_connection_access
    for each row execute function executor_hosted_personal_account_compatibility()`;
  yield* sql`drop trigger if exists executor_hosted_personal_link_compatibility
    on hosted_app_account_links`;
  yield* sql`create trigger executor_hosted_personal_link_compatibility
    before insert or update of app, requirement, subject, account on hosted_app_account_links
    for each row execute function executor_hosted_personal_account_compatibility()`;
});

/**
 * Hosted step 18. Caller holds the hosted migration lock. Turns every shared account into one
 * member's personal account, preserving its owner, usable app links and audit backup. Step 15's
 * compatibility triggers remain active during this one-time backfill and after it commits, so the
 * old server can keep writing through cutover without a repeated global scan.
 */
export const migratePersonalAccounts = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const orphans = yield* sql`select count(*)::int as accounts
    from (${sql.literal(newOwners)}) chosen where chosen.owner is null`;
  const [{ accounts }] = yield* Schema.decodeUnknownEffect(
    Schema.Tuple([Schema.Struct({ accounts: Schema.Number })]),
  )(orphans);
  if (accounts > 0) {
    const error = new SharedAccountsWithoutMember({ accounts });
    // The migration failure keeps only error tags, so log the count here.
    yield* Effect.logError(error.message);
    return yield* error;
  }
  // One-off record of what this step changed, so it can be audited and undone without a database
  // restore. The compatibility triggers add their later rows to the same table.
  const [{ run }] = yield* Schema.decodeUnknownEffect(Run)(
    yield* sql`select gen_random_uuid()::text as run`,
  );
  const owners = sql.literal(`(${newOwners})`);
  // `from`/`using` and the start of `where` over this run's records of one kind, as `b`.
  const recorded = (entry: string) =>
    sql`hosted_personal_accounts_backup b where b.run = ${run} and b.entry = ${entry}`;

  // Record everything while the accounts are still shared.
  yield* sql`insert into hosted_personal_accounts_backup
      (run, entry, account_id, outcome, new_owner, row)
    select ${run}, 'account', p.account_id, 'personal', o.owner, to_jsonb(p)
    from hosted_account_access p join ${owners} o on o.account_id = p.account_id`;
  yield* sql`insert into hosted_personal_accounts_backup
      (run, entry, account_id, outcome, reason, target, row)
    select ${run}, 'user_link', plan.account,
      case when plan.reason is not null then 'deleted'
        when exists (select 1 from hosted_app_account_links k
          where k.app = plan.app and k.requirement = plan.target and k.account = plan.account
            and k.subject is null) then 'covered'
        else 'converted' end,
      plan.reason, case when plan.reason is null then plan.target end, plan.row
    from (${sql.literal(userLinkPlan)}) plan`;
  yield* sql`insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, row)
    select ${run}, 'account_group', g.account_id, 'deleted', to_jsonb(g)
    from hosted_account_groups g join ${owners} o on o.account_id = g.account_id`;
  yield* sql`insert into hosted_personal_accounts_backup (run, entry, outcome, row)
    select ${run}, 'connection_access', 'deleted', to_jsonb(c)
    from hosted_connection_access c where c.destination ->> 'kind' = 'shared'`;

  // One app link per app, requirement and account, linked by the member whose user link was the
  // oldest. They are dated now, in the order of those user links, so they follow the app's
  // existing links, as links made by hand do.
  yield* sql`with converted as (
      select b.row ->> 'app' as app, b.target, b.account_id,
        (array_agg(b.row ->> 'subject' order by (b.row ->> 'created_at')::timestamptz,
          b.row ->> 'subject'))[1] as linked_by,
        min((b.row ->> 'created_at')::timestamptz) as first
      from ${recorded("user_link")} and b.outcome = 'converted'
      group by b.row ->> 'app', b.target, b.account_id
    ), inserted as (
      insert into hosted_app_account_links
        (app, requirement, subject, account, linked_by, created_at)
      select app, target, null, account_id, linked_by,
        now() + row_number() over (order by first, app, account_id) * interval '1 microsecond'
      from converted
      on conflict (app, requirement, account) where subject is null do nothing
      returning *
    )
    insert into hosted_personal_accounts_backup
      (run, entry, account_id, outcome, target, row)
    select ${run}, 'app_link', i.account, 'inserted', i.requirement, to_jsonb(i) from inserted i`;

  // Each account with a new app link serves it from the app's own source, as `addLink` saves
  // through `webhooks.link`: no actor, new intent the source worker reconciles. Its configuration
  // is kept and not recorded.
  const linkedSources = sql`(select distinct b.row ->> 'app' as app, b.account_id as account
    from ${recorded("app_link")}) n`;
  yield* sql`insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, row)
    select ${run}, 'webhook_source', s.account, 'relinked', jsonb_build_object('id', s.id,
      'app', s.app, 'account', s.account, 'actor', s.actor, 'status', s.status,
      'revision', s.revision)
    from executor_webhook_sources s join ${linkedSources} on n.app = s.app and n.account = s.account`;
  yield* sql`update executor_webhook_sources s
    set actor = null, accounts = '{}', status = 'pending', failure = null, retries = 0,
      revision = s.revision + 1
    from ${linkedSources} where n.app = s.app and n.account = s.account`;
  yield* sql`with created as (
      insert into executor_webhook_sources (id, app, owner, account, actor, accounts, config,
        revision, status, failure, reconciled_deployment, lease, lease_until, created_at, retries)
      select 'src_' || gen_random_uuid()::text, n.app, app.owner, n.account, null, '{}', '{}', 1,
        'pending', null, null, null, to_timestamp(0), now(), 0
      from ${linkedSources} join executor_apps app on app.id = n.app
      on conflict (app, account) do nothing
      returning id, app, account
    )
    insert into hosted_personal_accounts_backup (run, entry, account_id, outcome, row)
    select ${run}, 'webhook_source', c.account, 'created',
      jsonb_build_object('id', c.id, 'app', c.app, 'account', c.account)
    from created c`;

  // Remove and convert exactly what was recorded.
  yield* sql`delete from hosted_app_account_links l using ${recorded("user_link")}
    and l.app = b.row ->> 'app' and l.requirement = b.row ->> 'requirement'
    and l.subject = b.row ->> 'subject' and l.account = b.account_id`;
  yield* sql`delete from hosted_account_groups g using ${recorded("account_group")}
    and g.account_id = b.account_id and g.group_id = b.row ->> 'group_id'`;
  yield* sql`delete from hosted_connection_access c using ${recorded("connection_access")}
    and c.connection_id = b.row ->> 'connection_id'`;
  yield* sql`update hosted_account_access p
    set kind = 'personal', personal_user_id = b.new_owner, audience = null,
      revision = gen_random_uuid()::text
    from ${recorded("account")} and p.account_id = b.account_id and p.kind = 'shared'`;
});
