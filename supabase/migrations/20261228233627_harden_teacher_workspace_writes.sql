-- Harden teacher workspace writes. Reads remain tenant-scoped by RLS.
drop policy if exists "Teachers can create their workspace" on public.teacher_workspaces;
drop policy if exists "Teachers can update their workspace" on public.teacher_workspaces;
revoke all on table public.teacher_workspaces from anon, authenticated;
grant select on table public.teacher_workspaces to authenticated;

create or replace function public.save_teacher_workspace(
  p_students jsonb,
  p_classes jsonb,
  p_expected_revision bigint
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid := (select auth.uid());
  v_revision bigint;
begin
  if v_owner is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_students is null or jsonb_typeof(p_students) <> 'array'
     or p_classes is null or jsonb_typeof(p_classes) <> 'array' then
    raise exception 'Students and classes must be JSON arrays' using errcode = '22023';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'Invalid workspace revision' using errcode = '22023';
  end if;
  if jsonb_array_length(p_students) > 10000 or jsonb_array_length(p_classes) > 500 then
    raise exception 'Workspace exceeds the record limit' using errcode = '22023';
  end if;
  if octet_length(p_students::text) + octet_length(p_classes::text) > 5000000 then
    raise exception 'Workspace exceeds the 5 MB payload limit' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_students) as entry(item)
    where jsonb_typeof(item) <> 'object'
       or nullif(trim(item ->> 'id'), '') is null
       or nullif(trim(item ->> 'name'), '') is null
       or length(item ->> 'id') > 200
       or length(item ->> 'name') > 300
  ) then
    raise exception 'Every student needs a valid id and name' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_classes) as entry(item)
    where jsonb_typeof(item) <> 'object'
       or nullif(trim(item ->> 'id'), '') is null
       or nullif(trim(item ->> 'name'), '') is null
       or length(item ->> 'id') > 200
       or length(item ->> 'name') > 300
  ) then
    raise exception 'Every class needs a valid id and name' using errcode = '22023';
  end if;
  if exists (
    select item ->> 'id' from jsonb_array_elements(p_students) as entry(item)
    group by item ->> 'id' having count(*) > 1
  ) or exists (
    select item ->> 'id' from jsonb_array_elements(p_classes) as entry(item)
    group by item ->> 'id' having count(*) > 1
  ) then
    raise exception 'Student and class ids must be unique' using errcode = '22023';
  end if;

  insert into public.teacher_workspaces (owner_id, students, classes, revision, updated_at)
  values (v_owner, p_students, p_classes, 1, now())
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