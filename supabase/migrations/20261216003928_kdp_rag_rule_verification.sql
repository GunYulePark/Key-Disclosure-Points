begin;

create table public.kdp_rag_rule_checks (
  workspace_id uuid not null,
  batch_id text not null,
  checked_on date not null,
  observed_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[a-f0-9]{64}$'),
  rule_fingerprint text not null check (rule_fingerprint ~ '^[a-f0-9]{64}$'),
  version_count integer not null check (version_count > 0),
  passage_count integer not null check (passage_count > 0),
  primary key(workspace_id,batch_id,checked_on),
  foreign key(workspace_id,batch_id) references public.kdp_rag_batches(workspace_id,batch_id)
);
alter table public.kdp_rag_rule_checks enable row level security;
revoke all on public.kdp_rag_rule_checks from public,anon,authenticated,service_role;
grant select on public.kdp_rag_rule_checks to authenticated;
grant select,insert,update on public.kdp_rag_rule_checks to service_role;
create policy kdp_rag_rule_check_read on public.kdp_rag_rule_checks for select to authenticated
  using (exists (select 1 from public.kdp_rag_batches b
    where b.workspace_id = kdp_rag_rule_checks.workspace_id and b.batch_id = kdp_rag_rule_checks.batch_id and b.active));

create function kdp_private.kdp_record_rag_rule_check(
  ws uuid, basis text, manifest text, day date, fingerprint text, versions integer, passages integer, observed timestamptz
) returns table (recorded boolean, checked_on date, observed_at timestamptz)
language plpgsql security invoker set search_path = '' as $$
declare
  updated boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(ws::text,0));
  if day <> (clock_timestamp() at time zone 'Asia/Seoul')::date
     or (observed at time zone 'Asia/Seoul')::date is distinct from day or observed > clock_timestamp()
     or not exists (select 1 from public.kdp_rag_batches b
        where b.workspace_id=ws and b.batch_id=basis and b.active and b.checked_on<=day and b.manifest_sha256=manifest)
     or versions is distinct from (select count(*)::integer from public.kdp_rag_versions v
        where v.workspace_id=ws and v.batch_id=basis and v.kind='regulation')
     or passages is distinct from (select count(*)::integer from public.kdp_rag_passages p
        join public.kdp_rag_versions v using(workspace_id,batch_id,version_id)
        where p.workspace_id=ws and p.batch_id=basis and v.kind='regulation') then
    raise exception 'Rule confirmation does not match the active development batch';
  end if;
  insert into public.kdp_rag_rule_checks as c
    (workspace_id,batch_id,checked_on,manifest_sha256,rule_fingerprint,version_count,passage_count,observed_at)
  values (ws,basis,day,manifest,fingerprint,versions,passages,observed)
  on conflict on constraint kdp_rag_rule_checks_pkey do update
    set observed_at = greatest(c.observed_at,excluded.observed_at), recorded_at = clock_timestamp()
    where c.rule_fingerprint = excluded.rule_fingerprint
  returning true into updated;
  if updated is distinct from true then
    raise exception 'The active rules fingerprint differs from the previous confirmation';
  end if;
  return query select updated,c.checked_on,c.observed_at from public.kdp_rag_rule_checks c
    where c.workspace_id=ws and c.batch_id=basis and c.checked_on=day;
end;
$$;
revoke all on function kdp_private.kdp_record_rag_rule_check(uuid,text,text,date,text,integer,integer,timestamptz)
  from public,anon,authenticated;
grant execute on function kdp_private.kdp_record_rag_rule_check(uuid,text,text,date,text,integer,integer,timestamptz) to service_role;

create or replace function public.kdp_search_disclosure_rag_scoped(
  p_workspace uuid, p_query text, p_as_of date, p_kind text,
  p_company text default null, p_receipt text default null, p_series text default null,
  p_article text default null, p_version text default null,
  p_embedding extensions.vector default null, p_limit integer default 10,
  p_period_end date default null, p_kind_clock text default null
) returns table (
  rank bigint, passage_id text, version_id text, title text, body text, content_kind text,
  company_name text, receipt text, published_on date, available_on date, effective_on date, checked_through date,
  article text, source_url text, source_sha256 text, location jsonb, score double precision
)
language sql stable security invoker set search_path = '' as $$
  with terms as (
    select distinct lower(term) as term
    from regexp_split_to_table(left(coalesce(p_query,''),480),'[^[:alnum:]가-힣%]+') term
    where length(term) >= 2 limit 24
  ), visible_versions as materialized (
    select v.*, greatest(v.checked_through, latest.checked_on) as verified_through
    from public.kdp_rag_batches b join public.kdp_rag_versions v using (workspace_id,batch_id)
    left join lateral (
      select max(c.checked_on) as checked_on from public.kdp_rag_rule_checks c
      where c.workspace_id = b.workspace_id and c.batch_id = b.batch_id
    ) latest on v.kind = 'regulation'
    where b.workspace_id = p_workspace and b.active and v.kind = p_kind
      and p_kind in ('regulation','filing','precedent')
      and (p_company is null or v.company_id = p_company or v.company_name = p_company)
      and (p_receipt is null or v.receipt = p_receipt)
      and (p_series is null or v.series = p_series)
      and v.available_on <= p_as_of
      and (p_kind <> 'regulation' or coalesce(v.effective_on,v.published_on) <= p_as_of)
      and (p_kind <> 'regulation' or p_version is not null or p_as_of <= greatest(v.checked_through,latest.checked_on))
      -- A same-day DART date by itself cannot establish public availability at a particular minute.
      and (p_kind_clock is null or (p_kind = 'filing' and p_kind_clock ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        and (v.available_on < p_as_of or (v.details->>'authority' = 'KIND'
          and v.details->>'published_at' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
          and v.details->>'published_at' <= p_kind_clock))))
  ), selected_versions as (
    select v.* from visible_versions v
    where (p_version is not null and v.version_id = p_version)
      or (p_version is null and (p_kind <> 'regulation' or not exists (
        select 1 from visible_versions newer where newer.series = v.series
          and (coalesce(newer.effective_on,newer.published_on),newer.available_on,newer.version_id)
            > (coalesce(v.effective_on,v.published_on),v.available_on,v.version_id)
      )))
  ), scoped as materialized (
    select p.*, v.company_name, v.receipt, v.published_on, v.available_on, v.effective_on, v.verified_through as checked_through,
      lower(p.title || ' ' || p.body || ' ' || v.title || ' ' || coalesce(v.company_name,'') || ' ' || coalesce(p.article,'')) as keyword_text
    from selected_versions v join public.kdp_rag_passages p using (workspace_id,batch_id,version_id)
    where (p_article is null or p.article = p_article)
      and (p_period_end is null or (p_kind = 'filing'
        and coalesce(p.location->>'period_end',v.details->>'period_end') = p_period_end::text
        and (v.details->>'period_end' is null or v.details->>'period_end' = p_period_end::text)))
  ), keyword_rank as (
    select p.passage_id, row_number() over (order by count(*) desc,p.passage_id) as place
    from scoped p join terms t on strpos(p.keyword_text,t.term) > 0 group by p.passage_id
    order by place limit 30
  ), vector_rank as (
    select p.passage_id, row_number() over (order by p.embedding operator(extensions.<=>) p_embedding,p.passage_id) as place
    from scoped p where p_embedding is not null and extensions.vector_dims(p_embedding) = 384 and p.embedding is not null
    order by place limit 30
  ), combined as (
    select p.*, coalesce(1.0/(60+k.place),0) + coalesce(1.0/(60+d.place),0) as relevance
    from scoped p left join keyword_rank k using (passage_id) left join vector_rank d using (passage_id)
    where k.place is not null or d.place is not null
      or ((p_receipt is not null or p_article is not null) and nullif(btrim(coalesce(p_query,'')),'') is null)
  )
  select row_number() over (order by relevance desc,published_on desc,passage_id), passage_id,version_id,title,body,content_kind,
    company_name,receipt,published_on,available_on,effective_on,checked_through,article,source_url,source_sha256,location,relevance::double precision
  from combined order by 1 limit greatest(1,least(coalesce(p_limit,10),20));
$$;

commit;
