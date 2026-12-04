begin;

create table kdp_private.shared_chat_usage (
    workspace_id uuid not null references public.kdp_workspaces(id) on delete cascade,
    usage_day date not null,
    requests integer not null check (requests between 1 and 15),
    primary key (workspace_id, usage_day)
);

alter table kdp_private.shared_chat_usage enable row level security;
revoke all on kdp_private.shared_chat_usage from public, anon, authenticated;
grant select, insert, update on kdp_private.shared_chat_usage to service_role;

create function public.kdp_reserve_shared_chat(p_workspace uuid, p_user uuid)
returns boolean
language plpgsql
volatile
security invoker
set search_path = ''
as $$
begin
    if not exists (
        select 1 from public.kdp_workspace_members
        where workspace_id = p_workspace and user_id = p_user
    ) then
        return false;
    end if;

    insert into kdp_private.shared_chat_usage as usage (workspace_id, usage_day, requests)
    values (p_workspace, (now() at time zone 'Asia/Seoul')::date, 1)
    on conflict (workspace_id, usage_day) do update
        set requests = usage.requests + 1
        where usage.requests < 15;
    return found;
end;
$$;

revoke execute on function public.kdp_reserve_shared_chat(uuid, uuid) from public, anon, authenticated;
grant execute on function public.kdp_reserve_shared_chat(uuid, uuid) to service_role;

commit;
