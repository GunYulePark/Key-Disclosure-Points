begin;

create function public.kdp_search_disclosure_rag_scoped(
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
    select v.* from public.kdp_rag_batches b join public.kdp_rag_versions v using (workspace_id,batch_id)
    where b.workspace_id = p_workspace and b.active and v.kind = p_kind
      and p_kind in ('regulation','filing','precedent')
      and (p_company is null or v.company_id = p_company or v.company_name = p_company)
      and (p_receipt is null or v.receipt = p_receipt)
      and (p_series is null or v.series = p_series)
      and v.available_on <= p_as_of
      and (p_kind <> 'regulation' or coalesce(v.effective_on,v.published_on) <= p_as_of)
      and (p_kind <> 'regulation' or p_version is not null or p_as_of <= v.checked_through)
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
    select p.*, v.company_name, v.receipt, v.published_on, v.available_on, v.effective_on, v.checked_through,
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
revoke all on function public.kdp_search_disclosure_rag_scoped(uuid,text,date,text,text,text,text,text,text,extensions.vector,integer,date,text)
  from public, anon;
grant execute on function public.kdp_search_disclosure_rag_scoped(uuid,text,date,text,text,text,text,text,text,extensions.vector,integer,date,text)
  to authenticated, service_role;

create or replace function public.kdp_search_disclosure_rag(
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
  select * from public.kdp_search_disclosure_rag_scoped(p_workspace,p_query,p_as_of,p_kind,p_company,p_receipt,
    p_series,p_article,p_version,p_embedding,p_limit);
$$;

commit;
