begin;

create function public.kdp_rag_coverage_summary(p_workspace uuid, p_batch text)
returns table(scope text, version_count integer, passage_count integer, dart_count integer,
  kind_count integer, first_published date, last_published date)
language sql stable security invoker set search_path = '' as $$
  with counts as (
    select case when v.kind = 'filing' then v.company_id else v.kind end as scope,
      v.details->>'authority' as authority, v.published_on, count(p.passage_id)::integer as passages
    from public.kdp_rag_batches b join public.kdp_rag_versions v using(workspace_id,batch_id)
    left join public.kdp_rag_passages p using(workspace_id,batch_id,version_id)
    where b.workspace_id = p_workspace and b.batch_id = p_batch and b.active
    group by v.kind,v.company_id,v.version_id,v.details->>'authority',v.published_on
  )
  select c.scope, count(*)::integer, sum(c.passages)::integer,
    (count(*) filter (where c.authority = 'DART'))::integer,
    (count(*) filter (where c.authority = 'KIND'))::integer,
    min(c.published_on), max(c.published_on)
  from counts c group by c.scope order by c.scope;
$$;

revoke all on function public.kdp_rag_coverage_summary(uuid,text) from public,anon,authenticated,service_role;
grant execute on function public.kdp_rag_coverage_summary(uuid,text) to authenticated;

commit;
