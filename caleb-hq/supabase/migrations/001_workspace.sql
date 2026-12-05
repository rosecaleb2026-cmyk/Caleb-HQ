begin;
create table public.profiles (
 id uuid primary key references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 100),
 is_admin boolean not null default false
);
create table public.projects (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references public.profiles,
 title text not null check(length(trim(title)) between 1 and 180),
 description text not null default '', due date, created_at timestamptz not null default now()
);
create table public.project_members (
 project_id uuid references public.projects on delete cascade,
 user_id uuid references public.profiles on delete cascade,
 primary key(project_id,user_id)
);
create index project_members_user on public.project_members(user_id,project_id);
create table public.items (
 id uuid primary key default gen_random_uuid(), owner_id uuid not null default auth.uid() references public.profiles,
 project_id uuid references public.projects on delete cascade,
 kind text not null check(kind in ('task','note','event','milestone','finance','goal','template','announcement','comment','reminder')),
 title text not null check(length(trim(title)) between 1 and 180), body text not null default '',
 due date, status text not null default 'Open' check(status in ('Open','In progress','Done','Archived')),
 priority text not null default 'Normal' check(priority in ('Low','Normal','High')),
 assignee uuid references public.profiles, details jsonb not null default '{}', position double precision not null default extract(epoch from clock_timestamp()),
 completed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(jsonb_typeof(details)='object'),
 check(kind <> 'finance' or (project_id is null and due is not null and details ? 'amount' and (details->>'amount')::numeric >= 0)),
 check(kind <> 'goal' or (details ?& array['current','target'] and (details->>'current')::numeric >= 0 and (details->>'target')::numeric > 0))
);
create index items_project on public.items(project_id);
create index items_owner_due on public.items(owner_id,due);
create table public.activity (
 id bigint generated always as identity primary key, actor uuid references public.profiles,
 owner_id uuid not null, project_id uuid references public.projects on delete cascade, description text not null,
 created_at timestamptz not null default now()
);
create index activity_scope on public.activity(project_id,owner_id,created_at desc);
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.items enable row level security;
alter table public.activity enable row level security;
revoke all on public.profiles, public.projects,public.project_members,public.items,public.activity from public,anon,authenticated;
grant select on public.profiles,public.activity to authenticated;
grant select,delete on public.projects,public.project_members,public.items to authenticated;
grant insert(title,description,due) on public.projects to authenticated;
grant insert(project_id,user_id) on public.project_members to authenticated;
grant insert(kind,project_id,title,body,due,status,priority,assignee,details) on public.items to authenticated;
grant update(title,description,due) on public.projects to authenticated;
grant update(title,body,due,status,priority,assignee,details,position) on public.items to authenticated;
create policy directory on public.profiles for select to authenticated using (true);
-- Membership reads never query projects, avoiding recursive policies.
create policy member_read on public.project_members for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.profiles where id=(select auth.uid()) and is_admin));
create policy project_read on public.projects for select to authenticated using(owner_id=(select auth.uid()) or exists(select 1 from public.project_members m where m.project_id=id and m.user_id=(select auth.uid())));
create policy project_create on public.projects for insert to authenticated with check(owner_id=(select auth.uid()));
create policy project_edit on public.projects for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy project_remove on public.projects for delete to authenticated using(owner_id=(select auth.uid()));
create schema if not exists caleb_internal;
revoke all on schema caleb_internal from public,anon,authenticated;
grant usage on schema caleb_internal to authenticated;
create function caleb_internal.owns_project(scope uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.projects where id=scope and owner_id=auth.uid())
$$;
revoke all on function caleb_internal.owns_project(uuid) from public,anon;
grant execute on function caleb_internal.owns_project(uuid) to authenticated;
create policy invite on public.project_members for insert to authenticated with check(caleb_internal.owns_project(project_id) and exists(select 1 from public.profiles where id=(select auth.uid()) and is_admin));
create policy revoke_member on public.project_members for delete to authenticated using(caleb_internal.owns_project(project_id));
create function public.visible_scope(scope uuid, owner_uid uuid) returns boolean language sql stable security invoker set search_path='' as $$
 select case when scope is null then owner_uid=(select auth.uid()) else exists(select 1 from public.projects p where p.id=scope) end
$$;
create policy item_read on public.items for select to authenticated using(public.visible_scope(project_id,owner_id));
create policy item_create on public.items for insert to authenticated with check(owner_id=(select auth.uid()) and public.visible_scope(project_id,owner_id));
create policy item_edit on public.items for update to authenticated using(public.visible_scope(project_id,owner_id)) with check(public.visible_scope(project_id,owner_id));
create policy item_remove on public.items for delete to authenticated using(public.visible_scope(project_id,owner_id));
-- Individual finance entries can be shared read-only by their owner.
create table public.finance_readers (
 item_id uuid references public.items on delete cascade,
 user_id uuid references public.profiles on delete cascade,
 primary key(item_id,user_id)
);
create index finance_readers_user on public.finance_readers(user_id,item_id);
alter table public.finance_readers enable row level security;
revoke all on public.finance_readers from public,anon,authenticated;
grant select,delete on public.finance_readers to authenticated;
grant insert(item_id,user_id) on public.finance_readers to authenticated;
create function caleb_internal.owns_finance(entry uuid) returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(select 1 from public.items where id=entry and kind='finance' and owner_id=auth.uid())
$$;
revoke all on function caleb_internal.owns_finance(uuid) from public,anon;
grant execute on function caleb_internal.owns_finance(uuid) to authenticated;
create policy finance_grants_read on public.finance_readers for select to authenticated using(user_id=(select auth.uid()) or caleb_internal.owns_finance(item_id));
create policy finance_grants_add on public.finance_readers for insert to authenticated with check(caleb_internal.owns_finance(item_id));
create policy finance_grants_remove on public.finance_readers for delete to authenticated using(caleb_internal.owns_finance(item_id));
create policy explicitly_shared_finance on public.items for select to authenticated using(kind='finance' and exists(select 1 from public.finance_readers r where r.item_id=items.id and r.user_id=(select auth.uid())));
create policy activity_read on public.activity for select to authenticated using(public.visible_scope(project_id,owner_id));

create function caleb_internal.stamp() returns trigger language plpgsql set search_path='' as $$
begin
 new.updated_at=clock_timestamp();
 if new.status='Done' then
 if tg_op='INSERT' or old.status is distinct from 'Done' then new.completed_at=now(); else new.completed_at=old.completed_at; end if;
 else new.completed_at=null; end if;
 return new;
end $$;
create trigger stamp before insert or update on public.items for each row execute function caleb_internal.stamp();
create function caleb_internal.audit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then return null; end if;
 insert into public.activity(actor,owner_id,project_id,description) values(auth.uid(),new.owner_id,new.project_id,
 case when tg_op='INSERT' then 'Created ' when new.status='Done' and old.status is distinct from 'Done' then 'Completed ' else 'Updated ' end || new.title || case when new.kind='goal' then ' · ' || (new.details->>'current') || ' / ' || (new.details->>'target') else '' end);
 return null;
end $$;
create trigger audit after insert or update on public.items for each row execute function caleb_internal.audit();
create function caleb_internal.repeat_task() returns trigger language plpgsql security definer set search_path='' as $$
declare step interval;
begin
 if auth.uid() is null or new.kind <> 'task' or new.status <> 'Done' or old.status='Done' then return null; end if;
 step=case new.details->>'repeat' when 'Daily' then interval '1 day' when 'Weekly' then interval '7 days' when 'Monthly' then interval '1 month' end;
 if step is not null and not (old.details ? 'spawned') then
 insert into public.items(owner_id,project_id,kind,title,body,due,priority,assignee,details) values(new.owner_id,new.project_id,'task',new.title,new.body,(coalesce(new.due,current_date)+step)::date,new.priority,new.assignee,new.details-'spawned');
 update public.items set details=details||'{"spawned":true}' where id=new.id;
 end if; return null;
end $$;
create trigger recurring after update of status on public.items for each row execute function caleb_internal.repeat_task();
alter publication supabase_realtime add table public.items,public.projects,public.project_members,public.activity;
commit;
