
-- ===== Tier helpers =====
create or replace function public.tier_of(_uid uuid)
returns int language sql stable security definer set search_path = public as $$
  select coalesce(max(case r.role
      when 'developer' then 5 when 'principal' then 4 when 'admin' then 4
      when 'vice_principal' then 3 when 'teacher' then 2 else 1 end), 0)
  from public.user_roles r join public.profiles p on p.id = r.user_id
  where r.user_id = _uid and (p.status = 'approved' or r.role = 'developer')
$$;

-- Effective tier of the caller. Tiers 3+ only count after two-step verification (aal2).
create or replace function public.my_tier()
returns int language plpgsql stable security definer set search_path = public as $$
declare t int := public.tier_of(auth.uid());
begin
  if auth.uid() is null then return 0; end if;
  if t >= 3 and coalesce(auth.jwt() ->> 'aal', '') <> 'aal2' then
    return case when public.has_role(auth.uid(), 'teacher') then 2 else 1 end;
  end if;
  return t;
end $$;

create or replace function public.is_developer() returns boolean language sql stable security definer set search_path = public as $$ select public.my_tier() = 5 $$;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path = public as $$ select public.my_tier() >= 4 $$;
create or replace function public.is_vp() returns boolean language sql stable security definer set search_path = public as $$ select public.my_tier() >= 3 $$;
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path = public as $$ select public.my_tier() >= 2 $$;
create or replace function public.is_teacher() returns boolean language sql stable security definer set search_path = public as $$ select public.my_tier() >= 2 $$;

create or replace function public.can_edit_class(_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp() or (public.my_tier() >= 2 and exists (
    select 1 from public.classes c left join public.staff s on s.id = c.supervisor_staff_id
    where c.id = _class_id and public.teaches_grade(c.grade_id)
      and (c.owner_id = auth.uid() or s.user_id = auth.uid())
  ))
$$;

create or replace function public.can_edit_subject(_subject_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp() or (public.my_tier() >= 2 and exists (
    select 1 from public.subjects su
      join public.classes c on c.id = su.class_id
      left join public.staff s on s.id = su.teacher_staff_id
    where su.id = _subject_id
      and (public.can_edit_class(su.class_id) or (s.user_id = auth.uid() and public.teaches_grade(c.grade_id)))
  ))
$$;

create or replace function public.can_moderate_category(_cat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp() or (public.my_tier() >= 2 and exists (
    select 1 from public.forum_categories fc
    where fc.id = _cat and fc.grade_id is not null and public.teaches_grade(fc.grade_id)
  ))
$$;

-- Who may read a class's private files: VP+, its teachers, and approved students of that class.
create or replace function public.can_read_class(_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp()
    or public.can_edit_class(_class_id)
    or (public.my_tier() >= 2 and exists (select 1 from public.classes c where c.id = _class_id and public.teaches_grade(c.grade_id)))
    or (public.my_tier() >= 2 and exists (
          select 1 from public.subjects su join public.staff s on s.id = su.teacher_staff_id
          where su.class_id = _class_id and s.user_id = auth.uid()))
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.status = 'approved' and p.class_id = _class_id)
$$;

create or replace function public.safe_uuid(_t text)
returns uuid language plpgsql immutable set search_path = public as $$
begin
  return _t::uuid;
exception when others then
  return null;
end $$;

create or replace function public.can_read_class_path(_name text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.can_read_class(public.safe_uuid(split_part(_name, '/', 1))), false)
$$;

-- Upload permission checks used by the server upload function.
create or replace function public.can_upload_media(_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp() or (
    public.my_tier() >= 2 and split_part(_path, '/', 1) = 'classes'
    and coalesce(public.can_edit_class(public.safe_uuid(split_part(_path, '/', 2))), false)
  ) or (
    public.my_tier() >= 2 and split_part(_path, '/', 1) = 'classes'
    and exists (select 1 from public.subjects su where su.class_id = public.safe_uuid(split_part(_path, '/', 2)) and public.can_edit_subject(su.id))
  )
$$;

create or replace function public.can_upload_class_file(_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.can_edit_class(public.safe_uuid(split_part(_path, '/', 1))), false)
    or exists (select 1 from public.subjects su
               where su.class_id = public.safe_uuid(split_part(_path, '/', 1)) and public.can_edit_subject(su.id))
$$;

grant execute on function public.my_tier(), public.tier_of(uuid), public.can_upload_media(text), public.can_upload_class_file(text), public.can_read_class(uuid) to authenticated;

-- ===== Approval of classes and subjects (Vice Principal and above) =====
alter table public.classes add column if not exists approved boolean not null default false;
alter table public.subjects add column if not exists approved boolean not null default false;
update public.classes set approved = true;
update public.subjects set approved = true;

create or replace function public.approval_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or public.is_vp() then return new; end if;
  if tg_op = 'INSERT' then new.approved := false; else new.approved := old.approved; end if;
  return new;
end $$;
create trigger classes_approval_guard before insert or update on public.classes for each row execute function public.approval_guard();
create trigger subjects_approval_guard before insert or update on public.subjects for each row execute function public.approval_guard();

drop policy if exists "public read" on public.classes;
create policy "approved or editor" on public.classes for select using (approved or public.can_edit_class(id));
drop policy if exists "public read" on public.subjects;
create policy "approved or editor" on public.subjects for select using (
  (approved and exists (select 1 from public.classes c where c.id = class_id and c.approved))
  or public.can_edit_class(class_id) or public.can_edit_subject(id));

drop policy if exists "create in assigned grade" on public.classes;
create policy "create in assigned grade" on public.classes for insert to authenticated
  with check (public.is_vp() or (public.my_tier() >= 2 and public.teaches_grade(grade_id) and owner_id = auth.uid()));
drop policy if exists "edit own class" on public.classes;
create policy "edit own class" on public.classes for update to authenticated
  using (public.can_edit_class(id)) with check (public.is_vp() or public.teaches_grade(grade_id));

drop policy if exists "edit own subject" on public.subjects;
create policy "edit own subject" on public.subjects for update to authenticated
  using (public.can_edit_subject(id))
  with check (public.can_edit_class(class_id) or (public.can_edit_subject(id) and public.subject_class_unchanged(id, class_id)));

-- ===== Timetables and periods: Vice Principal and above =====
drop policy if exists "edit own timetable" on public.timetable_entries;
create policy "vp timetable" on public.timetable_entries for all to authenticated using (public.is_vp()) with check (public.is_vp());
drop policy if exists "staff write" on public.periods;
create policy "vp periods" on public.periods for all to authenticated using (public.is_vp()) with check (public.is_vp());

-- ===== Events, exams, honor board, gallery: Vice Principal and above =====
drop policy if exists "admin write" on public.events;
create policy "vp write" on public.events for all to authenticated using (public.is_vp()) with check (public.is_vp());
drop policy if exists "admin write" on public.exams;
create policy "vp write" on public.exams for all to authenticated using (public.is_vp()) with check (public.is_vp());
drop policy if exists "admin write" on public.honor_board;
create policy "vp write" on public.honor_board for all to authenticated using (public.is_vp()) with check (public.is_vp());
drop policy if exists "consented or staff" on public.honor_board;
create policy "consented or vp" on public.honor_board for select using (consent or public.is_vp());
drop policy if exists "admin write" on public.gallery;
create policy "vp write" on public.gallery for all to authenticated using (public.is_vp()) with check (public.is_vp());

-- ===== Posts: school-wide = VP+, teachers only scoped to their own grade/class/subject =====
drop policy if exists "admin posts" on public.posts;
create policy "vp posts" on public.posts for all to authenticated using (public.is_vp()) with check (public.is_vp());
drop policy if exists "teacher posts" on public.posts;
create policy "teacher posts" on public.posts for all to authenticated
  using (public.my_tier() >= 2 and author_id = auth.uid())
  with check (public.my_tier() >= 2 and author_id = auth.uid()
    and (class_id is not null or grade_id is not null or subject_id is not null)
    and (class_id is null or public.can_edit_class(class_id))
    and (subject_id is null or public.can_edit_subject(subject_id))
    and (grade_id is null or public.teaches_grade(grade_id)));

-- ===== Pages: principal edits all; VP edits safety =====
drop policy if exists "teacher safety" on public.pages;
create policy "vp safety" on public.pages for update to authenticated
  using (public.is_vp() and slug = 'safety') with check (slug = 'safety');

-- ===== Forum reports =====
drop policy if exists "moderators resolve" on public.forum_reports;
create policy "moderators resolve" on public.forum_reports for update to authenticated
  using (exists (select 1 from public.forum_posts p where p.id = post_id and public.can_moderate_thread(p.thread_id)))
  with check (exists (select 1 from public.forum_posts p where p.id = post_id and public.can_moderate_thread(p.thread_id)));

-- ===== Concerns: only Principal (4) and Vice Principal (3) =====
drop policy if exists "admin reads" on public.concerns;
drop policy if exists "admin updates" on public.concerns;
drop policy if exists "admin deletes" on public.concerns;
create policy "principal and vp read" on public.concerns for select to authenticated using (public.my_tier() in (3, 4));
create policy "principal and vp update" on public.concerns for update to authenticated using (public.my_tier() in (3, 4)) with check (public.my_tier() in (3, 4));

-- ===== Master-code access log: Developer only =====
drop policy if exists "admin read" on public.super_admin_attempts;
create policy "developer read" on public.super_admin_attempts for select to authenticated using (public.is_developer());

-- ===== Profiles: tier-aware; Developer hidden from everyone else =====
drop policy if exists "read own or staff" on public.profiles;
drop policy if exists "update own, teacher students, admin all" on public.profiles;
drop policy if exists "admin delete" on public.profiles;
create policy "read own, children, or staff" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_parent_of(id)
    or (public.is_staff() and (public.tier_of(id) < 5 or public.is_developer())));
create policy "update own or lower tier" on public.profiles for update to authenticated
  using (id = auth.uid() or (public.is_staff() and public.my_tier() > public.tier_of(id)
          and (public.is_admin() or requested_role in ('student','parent'))))
  with check (id = auth.uid() or (public.is_staff() and public.my_tier() > public.tier_of(id)));
create policy "principal deletes lower tier" on public.profiles for delete to authenticated
  using (public.is_admin() and public.my_tier() > public.tier_of(id));

create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or current_setting('app.bypass_profile_guard', true) = 'on' then return new; end if;
  new.id := old.id;
  new.created_at := old.created_at;
  if old.id <> auth.uid() and public.is_staff() and public.my_tier() > public.tier_of(old.id) then
    if not public.is_admin() then
      new.requested_role := old.requested_role;
      new.staff_id := old.staff_id;
    end if;
    return new;
  end if;
  -- Self-edits (and anyone not allowed) may only change names and photo consent.
  new.requested_role := old.requested_role;
  new.staff_id := old.staff_id;
  new.status := old.status;
  new.muted_until := old.muted_until;
  new.grade_id := old.grade_id;
  new.class_id := old.class_id;
  return new;
end $$;

-- ===== Roles: only changed through set_user_tier (or the server master code) =====
drop policy if exists "admin manage roles" on public.user_roles;
drop policy if exists "admin remove roles" on public.user_roles;

create or replace function public.set_user_tier(p_user uuid, p_tier int)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_my int := public.my_tier();
  v_old int := public.tier_of(p_user);
  v_req public.app_role;
  v_first text; v_last text; v_email text; v_staff uuid;
begin
  if p_user is null or p_user = auth.uid() then raise exception 'FORBIDDEN'; end if;
  if v_my < 3 or v_old >= v_my or p_tier < 0 or p_tier > 4 or p_tier >= v_my then
    raise exception 'FORBIDDEN';
  end if;
  select requested_role, first_name, last_name, staff_id into v_req, v_first, v_last, v_staff
    from public.profiles where id = p_user;
  if not found then raise exception 'NOT_FOUND'; end if;

  delete from public.user_roles where user_id = p_user
    and role in ('admin','principal','vice_principal','teacher','student','parent');
  if p_tier = 1 then
    insert into public.user_roles (user_id, role) values (p_user, case when v_req = 'parent' then 'parent'::public.app_role else 'student'::public.app_role end);
  elsif p_tier = 2 then
    insert into public.user_roles (user_id, role) values (p_user, 'teacher');
  elsif p_tier = 3 then
    insert into public.user_roles (user_id, role) values (p_user, 'vice_principal');
  elsif p_tier = 4 then
    insert into public.user_roles (user_id, role) values (p_user, 'principal');
  end if;

  perform set_config('app.bypass_profile_guard', 'on', true);
  if p_tier >= 1 then
    update public.profiles set status = 'approved' where id = p_user and status = 'pending';
  end if;
  if p_tier >= 2 and v_staff is null then
    select email into v_email from auth.users where id = p_user;
    insert into public.staff (user_id, name_ar, name_en, email)
      values (p_user, trim(v_first || ' ' || v_last), trim(v_first || ' ' || v_last), coalesce(v_email, ''))
      on conflict (user_id) do update set user_id = excluded.user_id
      returning id into v_staff;
    update public.profiles set staff_id = v_staff where id = p_user;
  end if;
  perform set_config('app.bypass_profile_guard', 'off', true);

  insert into public.audit_logs (actor_id, actor_label, action, entity, entity_id, summary)
  values (auth.uid(), coalesce((select trim(first_name || ' ' || last_name) from public.profiles where id = auth.uid()), ''),
          'tier_change', 'user', p_user::text, format('tier %s -> %s', v_old, p_tier));
end $$;
revoke execute on function public.set_user_tier(uuid, int) from anon;
grant execute on function public.set_user_tier(uuid, int) to authenticated;

-- Can the caller manage (ban, delete data of) this user?
create or replace function public.can_manage_user(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select p_user <> auth.uid() and public.is_admin() and public.my_tier() > public.tier_of(p_user)
$$;
grant execute on function public.can_manage_user(uuid) to authenticated;

-- ===== Forum author label uses tiers =====
create or replace function public.forum_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p record;
  v_tier int;
  v_kind text;
  v_txt text;
  v_recent int;
  v_locked boolean;
begin
  if auth.uid() is null then return new; end if;
  select * into p from public.profiles where id = auth.uid();
  if p is null or not public.can_post() then raise exception 'NOT_ALLOWED'; end if;
  v_tier := public.tier_of(auth.uid());
  v_kind := case when v_tier >= 3 then 'admin' when v_tier = 2 then 'teacher'
                 when public.has_role(auth.uid(), 'parent') then 'parent' else 'student' end;
  new.author_id := auth.uid();
  new.author_first_name := left(p.first_name, 40);
  new.author_grade_id := p.grade_id;
  new.author_kind := v_kind;
  new.hidden := false;
  new.created_at := now();
  if tg_table_name = 'forum_posts' then
    select locked into v_locked from public.forum_threads where id = new.thread_id;
    if coalesce(v_locked, true) then raise exception 'THREAD_LOCKED'; end if;
    v_txt := new.body;
    if v_tier < 2 then
      select count(*) into v_recent from public.forum_posts
        where author_id = auth.uid() and created_at > now() - interval '10 minutes';
      if v_recent >= 5 then raise exception 'RATE_LIMIT'; end if;
    end if;
  else
    new.locked := false; new.pinned := false; new.post_count := 0;
    v_txt := new.title;
    if v_tier < 2 then
      select count(*) into v_recent from public.forum_threads
        where author_id = auth.uid() and created_at > now() - interval '10 minutes';
      if v_recent >= 3 then raise exception 'RATE_LIMIT'; end if;
    end if;
  end if;
  if char_length(trim(coalesce(v_txt, ''))) < 2 then raise exception 'TOO_SHORT'; end if;
  if v_tier < 2 and public.has_contact_info(v_txt) then raise exception 'CONTACT_INFO'; end if;
  if public.contains_blocked(v_txt) then raise exception 'PROFANITY'; end if;
  return new;
end $$;

-- ===== Storage: reads by policy, all writes go through the server upload function =====
drop policy if exists "site media staff upload" on storage.objects;
drop policy if exists "site media staff update" on storage.objects;
drop policy if exists "site media staff delete" on storage.objects;
drop policy if exists "class files members read" on storage.objects;
drop policy if exists "class files teacher upload" on storage.objects;
drop policy if exists "class files teacher delete" on storage.objects;
create policy "class files class members read" on storage.objects for select to authenticated
  using (bucket_id = 'class-files' and public.can_read_class_path(name));
