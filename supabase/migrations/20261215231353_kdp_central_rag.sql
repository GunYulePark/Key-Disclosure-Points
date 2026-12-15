begin;

create extension if not exists vector with schema extensions;

create table public.kdp_rag_batches (
  workspace_id uuid not null references public.kdp_workspaces(id),
  batch_id text not null check (batch_id ~ '^[a-f0-9]{64}$'),
  checked_on date not null,
  embedding_model text not null,
  version_count integer not null check (version_count > 0),
  passage_count integer not null check (passage_count > 0),
  manifest_sha256 text not null check (manifest_sha256 ~ '^[a-f0-9]{64}$'),
  active boolean not null default false,
  published_at timestamptz,
  primary key (workspace_id,batch_id)
);
create unique index kdp_rag_active_batch on public.kdp_rag_batches(workspace_id) where active;

create table public.kdp_rag_versions (
  workspace_id uuid not null,
  batch_id text not null,
  version_id text not null,
  series text not null,
  kind text not null check (kind in ('regulation','filing','precedent')),
  company_id text,
  company_name text,
  receipt text check (receipt is null or receipt ~ '^[0-9]{14}$'),
  title text not null,
  published_on date not null,
  available_on date not null check (available_on >= published_on),
  effective_on date,
  checked_through date not null check (checked_through >= available_on),
  source_url text not null check (source_url like 'https://%'),
  source_sha256 text check (source_sha256 is null or source_sha256 ~ '^[a-f0-9]{64}$'),
  details jsonb not null default '{}',
  row_sha256 text not null check (row_sha256 ~ '^[a-f0-9]{64}$'),
  primary key (workspace_id,batch_id,version_id),
  foreign key (workspace_id,batch_id) references public.kdp_rag_batches(workspace_id,batch_id),
  check ((kind = 'filing' and company_id is not null and company_id in ('ckd','hold','kb') and receipt is not null)
      or (kind = 'precedent' and company_id is null and receipt is not null)
      or (kind = 'regulation' and company_id is null and receipt is null))
);
create index kdp_rag_version_scope on public.kdp_rag_versions(workspace_id,batch_id,kind,series,available_on,effective_on);
create index kdp_rag_version_receipt on public.kdp_rag_versions(workspace_id,batch_id,receipt) where receipt is not null;

create table public.kdp_rag_passages (
  workspace_id uuid not null,
  batch_id text not null,
  passage_id text not null,
  version_id text not null,
  title text not null,
  body text not null check (length(body) between 1 and 4000),
  content_kind text not null check (content_kind in ('official_text','excerpt','table_fields','summary','location_only')),
  article text,
  source_url text not null check (source_url like 'https://%'),
  source_sha256 text check (source_sha256 is null or source_sha256 ~ '^[a-f0-9]{64}$'),
  location jsonb not null check (jsonb_typeof(location) = 'object' and location <> '{}'),
  embedding extensions.vector(384),
  row_sha256 text not null check (row_sha256 ~ '^[a-f0-9]{64}$'),
  primary key (workspace_id,batch_id,passage_id),
  foreign key (workspace_id,batch_id,version_id) references public.kdp_rag_versions(workspace_id,batch_id,version_id)
);
create index kdp_rag_passage_version on public.kdp_rag_passages(workspace_id,batch_id,version_id,article);

alter table public.kdp_rag_batches enable row level security;
alter table public.kdp_rag_versions enable row level security;
alter table public.kdp_rag_passages enable row level security;
revoke all on public.kdp_rag_batches, public.kdp_rag_versions, public.kdp_rag_passages
  from public, anon, authenticated, service_role;
grant select on public.kdp_rag_batches, public.kdp_rag_versions, public.kdp_rag_passages to authenticated;
grant select, insert, update on public.kdp_rag_batches to service_role;
grant select, insert on public.kdp_rag_versions, public.kdp_rag_passages to service_role;
create policy kdp_rag_batch_read on public.kdp_rag_batches for select to authenticated
  using (active and kdp_private.can_read(workspace_id));
create policy kdp_rag_version_read on public.kdp_rag_versions for select to authenticated
  using (exists (select 1 from public.kdp_rag_batches b
    where b.workspace_id = kdp_rag_versions.workspace_id and b.batch_id = kdp_rag_versions.batch_id and b.active));
create policy kdp_rag_passage_read on public.kdp_rag_passages for select to authenticated
  using (exists (select 1 from public.kdp_rag_batches b
    where b.workspace_id = kdp_rag_passages.workspace_id and b.batch_id = kdp_rag_passages.batch_id and b.active));

-- The transfer uses IEEE 754 binary32 in little-endian order. PostgreSQL's vector stores the same values.
create function kdp_private.kdp_decode_rag_vector(encoded text) returns extensions.vector
language plpgsql immutable strict security invoker set search_path = '' as $$
declare
  bytes bytea := decode(encoded,'base64');
  output real[] := '{}';
  exponent integer;
  mantissa integer;
  sign integer;
begin
  if octet_length(bytes) <> 1536 then raise exception 'Invalid RAG vector length'; end if;
  for i in 0..383 loop
    exponent := ((get_byte(bytes,4*i+3) & 127) * 2) + (get_byte(bytes,4*i+2) >> 7);
    mantissa := (get_byte(bytes,4*i+2) & 127)*65536 + get_byte(bytes,4*i+1)*256 + get_byte(bytes,4*i);
    sign := case when get_byte(bytes,4*i+3) >= 128 then -1 else 1 end;
    if exponent = 255 then raise exception 'Nonfinite RAG vector'; end if;
    output := array_append(output, (sign * case when exponent = 0
      then mantissa * power(2::double precision,-149)
      else (8388608 + mantissa) * power(2::double precision,exponent-150) end)::real);
  end loop;
  return output::extensions.vector;
end;
$$;
revoke all on function kdp_private.kdp_decode_rag_vector(text) from public, anon, authenticated;
grant execute on function kdp_private.kdp_decode_rag_vector(text) to service_role;

create function kdp_private.kdp_publish_rag_batch(ws uuid, target_batch text) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  manifest public.kdp_rag_batches%rowtype;
  actual text;
begin
  perform pg_advisory_xact_lock(hashtextextended(ws::text,0));
  select * into strict manifest from public.kdp_rag_batches where workspace_id = ws and batch_id = target_batch;
  if manifest.active then return; end if;
  if exists (select 1 from public.kdp_rag_batches where workspace_id = ws and active and checked_on > manifest.checked_on) then
    raise exception 'A newer RAG batch is already active';
  end if;
  select encode(sha256(convert_to(string_agg(row_sha256,'' order by part, id collate "C"),'UTF8')),'hex') into actual
  from (
    select 0 as part, version_id as id, row_sha256 from public.kdp_rag_versions where workspace_id = ws and batch_id = target_batch
    union all
    select 1, passage_id, row_sha256 from public.kdp_rag_passages where workspace_id = ws and batch_id = target_batch
  ) x;
  if (select count(*) from public.kdp_rag_versions where workspace_id = ws and batch_id = target_batch) <> manifest.version_count
     or (select count(*) from public.kdp_rag_passages where workspace_id = ws and batch_id = target_batch) <> manifest.passage_count
     or actual is distinct from manifest.manifest_sha256 then
    raise exception 'RAG batch is incomplete or manifest differs';
  end if;
  update public.kdp_rag_batches set active = false where workspace_id = ws and active;
  update public.kdp_rag_batches set active = true, published_at = clock_timestamp() where workspace_id = ws and batch_id = target_batch;
end;
$$;
revoke all on function kdp_private.kdp_publish_rag_batch(uuid,text) from public, anon, authenticated;
grant execute on function kdp_private.kdp_publish_rag_batch(uuid,text) to service_role;

create function public.kdp_search_disclosure_rag(
  p_workspace uuid, p_query text, p_as_of date, p_kind text,
  p_company text default null, p_receipt text default null, p_series text default null,
  p_article text default null, p_version text default null,
  p_embedding extensions.vector default null, p_limit integer default 10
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
    select v.* from public.kdp_rag_batches b join public.kdp_rag_versions v using (workspace_id,batch_id)
    where b.workspace_id = p_workspace and b.active and v.kind = p_kind
      and p_kind in ('regulation','filing','precedent')
      and (p_company is null or v.company_id = p_company or v.company_name = p_company)
      and (p_receipt is null or v.receipt = p_receipt)
      and (p_series is null or v.series = p_series)
      and v.available_on <= p_as_of
      and (p_kind <> 'regulation' or coalesce(v.effective_on,v.published_on) <= p_as_of)
      and (p_kind <> 'regulation' or p_version is not null or p_as_of <= v.checked_through)
  ), selected_versions as (
    select v.* from visible_versions v
    where (p_version is not null and v.version_id = p_version)
      or (p_version is null and (p_kind <> 'regulation' or not exists (
        select 1 from visible_versions newer where newer.series = v.series
          and (coalesce(newer.effective_on,newer.published_on),newer.available_on,newer.version_id)
            > (coalesce(v.effective_on,v.published_on),v.available_on,v.version_id)
      )))
  ), scoped as materialized (
    select p.*, v.company_name, v.receipt, v.published_on, v.available_on, v.effective_on, v.checked_through,
      lower(p.title || ' ' || p.body || ' ' || v.title || ' ' || coalesce(v.company_name,'') || ' ' || coalesce(p.article,'')) as keyword_text
    from selected_versions v join public.kdp_rag_passages p using (workspace_id,batch_id,version_id)
    where p_article is null or p.article = p_article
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
revoke all on function public.kdp_search_disclosure_rag(uuid,text,date,text,text,text,text,text,text,extensions.vector,integer)
  from public, anon;
grant execute on function public.kdp_search_disclosure_rag(uuid,text,date,text,text,text,text,text,text,extensions.vector,integer)
  to authenticated, service_role;

commit;
