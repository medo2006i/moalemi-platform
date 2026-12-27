-- One cloud workspace per teacher. Auth identity is the tenant boundary.
create table if not exists public.teacher_workspaces (
  owner_id uuid primary key references auth.users (id) on delete cascade,
  students jsonb not null default '[]'::jsonb,
  classes jsonb not null default '[]'::jsonb,
  revision bigint not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  constraint teacher_workspaces_students_array check (jsonb_typeof(students) = 'array'),
  constraint teacher_workspaces_classes_array check (jsonb_typeof(classes) = 'array')
);

alter table public.teacher_workspaces enable row level security;

drop policy if exists "Teachers can read their workspace" on public.teacher_workspaces;
create policy "Teachers can read their workspace"
  on public.teacher_workspaces for select to authenticated
  using ((select auth.uid()) = owner_id);

drop policy if exists "Teachers can create their workspace" on public.teacher_workspaces;
create policy "Teachers can create their workspace"
  on public.teacher_workspaces for insert to authenticated
  with check ((select auth.uid()) = owner_id);

drop policy if exists "Teachers can update their workspace" on public.teacher_workspaces;
create policy "Teachers can update their workspace"
  on public.teacher_workspaces for update to authenticated
  using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);

revoke all on table public.teacher_workspaces from anon, authenticated;
grant select, insert, update on table public.teacher_workspaces to authenticated;

create or replace function public.save_teacher_workspace(
  p_students jsonb,
  p_classes jsonb,
  p_expected_revision bigint
)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_revision bigint;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_students is null or jsonb_typeof(p_students) <> 'array'
     or p_classes is null or jsonb_typeof(p_classes) <> 'array' then
    raise exception 'Students and classes must be JSON arrays' using errcode = '22023';
  end if;
  if jsonb_array_length(p_students) > 10000 or jsonb_array_length(p_classes) > 500 then
    raise exception 'Workspace exceeds the record limit' using errcode = '22023';
  end if;
  if p_expected_revision < 0 then
    raise exception 'Invalid workspace revision' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_students) as entry(item)
    where jsonb_typeof(item) <> 'object'
       or nullif(trim(item ->> 'id'), '') is null
       or nullif(trim(item ->> 'name'), '') is null
  ) then
    raise exception 'Every student needs an id and name' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_classes) as entry(item)
    where jsonb_typeof(item) <> 'object'
       or nullif(trim(item ->> 'id'), '') is null
       or nullif(trim(item ->> 'name'), '') is null
  ) then
    raise exception 'Every class needs an id and name' using errcode = '22023';
  end if;

  insert into public.teacher_workspaces (owner_id, students, classes, revision, updated_at)
  values ((select auth.uid()), p_students, p_classes, 1, now())
  on conflict (owner_id) do update
    set students = excluded.students,
        classes = excluded.classes,
        revision = public.teacher_workspaces.revision + 1,
        updated_at = now()
    where public.teacher_workspaces.revision = p_expected_revision
  returning revision into v_revision;

  if v_revision is null then
    raise exception 'Workspace changed in another session; reload before saving'
      using errcode = '40001';
  end if;
  return v_revision;
end;
$$;

revoke all on function public.save_teacher_workspace(jsonb, jsonb, bigint) from public, anon;
grant execute on function public.save_teacher_workspace(jsonb, jsonb, bigint) to authenticated;
