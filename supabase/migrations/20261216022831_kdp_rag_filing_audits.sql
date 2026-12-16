begin;

create table public.kdp_rag_filing_audits (
  workspace_id uuid not null,
  batch_id text not null,
  start_on date not null,
  through_on date not null check (through_on >= start_on),
  observed_at timestamptz not null,
  source_sha256 text not null check (source_sha256 ~ '^[a-f0-9]{64}$'),
  portal_groups jsonb not null check (jsonb_typeof(portal_groups) = 'array' and jsonb_array_length(portal_groups) = 6),
  primary key(workspace_id,batch_id,start_on,through_on),
  foreign key(workspace_id,batch_id) references public.kdp_rag_batches(workspace_id,batch_id)
);
alter table public.kdp_rag_filing_audits enable row level security;
revoke all on public.kdp_rag_filing_audits from public,anon,authenticated,service_role;
grant select on public.kdp_rag_filing_audits to authenticated;
grant select,insert,update on public.kdp_rag_filing_audits to service_role;
create policy kdp_rag_filing_audit_read on public.kdp_rag_filing_audits for select to authenticated
  using (exists (select 1 from public.kdp_rag_batches b
    where b.workspace_id = kdp_rag_filing_audits.workspace_id and b.batch_id = kdp_rag_filing_audits.batch_id and b.active));

create function kdp_private.kdp_record_rag_filing_audit(
  ws uuid, basis text, manifest text, first_day date, last_day date, observed timestamptz,
  proof text, groups jsonb, cohort jsonb
) returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  result jsonb;
  changed boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(ws::text,0));
  if first_day is null or last_day is null or last_day < first_day or observed is null or observed > clock_timestamp()
     or last_day > (observed at time zone 'Asia/Seoul')::date
     or not exists (select 1 from public.kdp_rag_batches b where b.workspace_id = ws and b.batch_id = basis
       and b.active and b.manifest_sha256 = manifest and b.checked_on >= last_day)
     or jsonb_typeof(groups) is distinct from 'array' or jsonb_array_length(groups) <> 6
     or jsonb_typeof(cohort) is distinct from 'array' or jsonb_array_length(cohort) > 2500 then
    raise exception 'Filing audit does not match the active development batch';
  end if;
  if (select count(distinct (g.authority,g.company)) <> 6 or count(*) <> 6 or
             count(*) filter (where g.authority in ('DART','KIND') and g.company in ('ckd','hold','kb')) <> 6
      from jsonb_to_recordset(groups) g(authority text,company text))
     or exists (select 1 from jsonb_to_recordset(cohort) c(authority text,company text,receipt text,published date,excluded boolean)
       where c.authority is null or c.authority not in ('DART','KIND') or c.company is null or c.company not in ('ckd','hold','kb')
         or c.receipt is null or c.receipt !~ '^[0-9]{14}$' or c.published is null or c.published not between first_day and last_day
         or c.excluded is null)
     or exists (select 1 from jsonb_to_recordset(cohort) c(authority text,receipt text)
       group by c.authority,c.receipt having count(*) > 1) then
    raise exception 'Filing audit contains an invalid portal cohort';
  end if;

  with candidates as (
    select c.*,exists (select 1 from public.kdp_rag_versions v join public.kdp_rag_passages p using(workspace_id,batch_id,version_id)
      where v.workspace_id = ws and v.batch_id = basis and v.kind = 'filing' and v.company_id = c.company and v.receipt = c.receipt
        and v.published_on = c.published and v.details->>'authority' = c.authority and p.source_sha256 is not null
        and (nullif(p.location->>'xpath','') is not null or nullif(p.location->>'page','') is not null)) as indexed
    from jsonb_to_recordset(cohort) c(authority text,company text,receipt text,published date,excluded boolean)
  ), tallied as (
    select g.authority,g.company,g.listed,g.candidates,g.excluded,g.indexed, count(c.receipt) as actual_candidates,
      count(*) filter (where c.excluded) as actual_excluded, count(*) filter (where c.indexed) as actual_indexed,
      count(*) filter (where c.excluded and c.indexed) as contradictory
    from jsonb_to_recordset(groups) g(authority text,company text,listed integer,candidates integer,excluded integer,indexed integer)
    left join candidates c using(authority,company)
    group by g.authority,g.company,g.listed,g.candidates,g.excluded,g.indexed
  )
  select jsonb_agg(jsonb_build_object('authority',t.authority,'company',t.company,'listed',t.listed,
           'candidates',t.candidates,'excluded',t.excluded,'indexed',t.indexed) order by t.authority,t.company) into result
  from tallied t where t.listed >= t.candidates and t.candidates = t.actual_candidates
    and t.excluded = t.actual_excluded and t.indexed = t.actual_indexed and t.contradictory = 0;
  if result is null or jsonb_array_length(result) <> 6 then
    raise exception 'Filing audit counts differ from the active evidence';
  end if;

  insert into public.kdp_rag_filing_audits as a (workspace_id,batch_id,start_on,through_on,observed_at,source_sha256,portal_groups)
  values (ws,basis,first_day,last_day,observed,proof,result)
  on conflict on constraint kdp_rag_filing_audits_pkey do update
    set observed_at = excluded.observed_at, source_sha256 = excluded.source_sha256, portal_groups = excluded.portal_groups
    where a.observed_at < excluded.observed_at
  returning true into changed;
  return coalesce(changed,false);
end;
$$;
revoke all on function kdp_private.kdp_record_rag_filing_audit(uuid,text,text,date,date,timestamptz,text,jsonb,jsonb)
  from public,anon,authenticated;
grant execute on function kdp_private.kdp_record_rag_filing_audit(uuid,text,text,date,date,timestamptz,text,jsonb,jsonb) to service_role;

commit;
