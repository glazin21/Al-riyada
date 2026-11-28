
create extension if not exists pgcrypto with schema extensions;

-- ========== ENUMS ==========
create type public.app_role as enum ('admin','teacher','student','parent');
create type public.account_status as enum ('pending','approved','banned');

-- ========== CORE ACADEMIC TABLES ==========
create table public.grades (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  name_ar text not null default '',
  name_en text not null default '',
  description_ar text not null default '',
  description_en text not null default '',
  stage text not null default 'intermediate' check (stage in ('intermediate','preparatory')),
  icon text not null default 'book-open',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.staff (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique,
  name_ar text not null default '',
  name_en text not null default '',
  title_ar text not null default '',
  title_en text not null default '',
  email text not null default '',
  photo_url text,
  bio_ar text not null default '',
  bio_en text not null default '',
  in_directory boolean not null default true,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid not null references public.grades(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,80}$'),
  name_ar text not null default '',
  name_en text not null default '',
  branch text check (branch in ('scientific','literary')),
  description_ar text not null default '',
  description_en text not null default '',
  supervisor_staff_id uuid references public.staff(id) on delete set null,
  owner_id uuid default auth.uid(),
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name_ar text not null default '',
  name_en text not null default '',
  image_url text,
  alt_ar text not null default '',
  alt_en text not null default '',
  icon text not null default 'book-open',
  teacher_staff_id uuid references public.staff(id) on delete set null,
  teacher_name_ar text not null default '',
  teacher_name_en text not null default '',
  description_ar text not null default '',
  description_en text not null default '',
  weekly_hours int check (weekly_hours is null or (weekly_hours between 0 and 40)),
  room text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.periods (
  id uuid primary key default gen_random_uuid(),
  name_ar text not null default '',
  name_en text not null default '',
  start_time time not null,
  end_time time not null,
  sort int not null default 0
);

create table public.timetable_entries (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  day smallint not null check (day between 0 and 4),
  period_id uuid not null references public.periods(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  room text not null default '',
  unique (class_id, day, period_id)
);

-- ========== PROFILES & ROLES ==========
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '' check (char_length(first_name) <= 60),
  last_name text not null default '' check (char_length(last_name) <= 80),
  requested_role public.app_role not null default 'student',
  status public.account_status not null default 'pending',
  grade_id uuid references public.grades(id) on delete set null,
  class_id uuid references public.classes(id) on delete set null,
  staff_id uuid references public.staff(id) on delete set null,
  muted_until timestamptz,
  photo_consent boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  role public.app_role not null,
  unique (user_id, role)
);

create table public.grade_teachers (
  grade_id uuid not null references public.grades(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  primary key (grade_id, user_id)
);

create table public.parent_links (
  parent_id uuid not null references public.profiles(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (parent_id, student_id)
);

create table public.invite_codes (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  label text not null default '',
  created_by uuid,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '14 days',
  used_by uuid,
  used_at timestamptz,
  revoked boolean not null default false
);

-- ========== CONTENT ==========
create table public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.pages (
  slug text primary key check (slug ~ '^[a-z0-9-]{1,60}$'),
  title_ar text not null default '',
  title_en text not null default '',
  body_ar text not null default '',
  body_en text not null default '',
  updated_at timestamptz not null default now(),
  updated_by uuid,
  updated_by_name text not null default ''
);

create table public.page_versions (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.pages(slug) on delete cascade,
  title_ar text not null default '',
  title_en text not null default '',
  body_ar text not null default '',
  body_en text not null default '',
  created_at timestamptz not null default now(),
  created_by uuid,
  created_by_name text not null default ''
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'news' check (kind in ('news','announcement')),
  title_ar text not null default '',
  title_en text not null default '',
  body_ar text not null default '',
  body_en text not null default '',
  pinned boolean not null default false,
  published_at timestamptz not null default now(),
  grade_id uuid references public.grades(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  author_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.homework (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid not null references public.subjects(id) on delete cascade,
  title_ar text not null default '',
  title_en text not null default '',
  body_ar text not null default '',
  body_en text not null default '',
  due_date date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete cascade,
  title_ar text not null default '',
  title_en text not null default '',
  file_path text not null default '',
  file_name text not null default '',
  mime text not null default '',
  size_bytes bigint not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null default '',
  title_en text not null default '',
  description_ar text not null default '',
  description_en text not null default '',
  location_ar text not null default '',
  location_en text not null default '',
  starts_on date not null,
  ends_on date,
  created_at timestamptz not null default now()
);

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  grade_id uuid references public.grades(id) on delete cascade,
  class_id uuid references public.classes(id) on delete cascade,
  subject_ar text not null default '',
  subject_en text not null default '',
  exam_date date not null,
  start_time time,
  end_time time,
  notes_ar text not null default '',
  notes_en text not null default '',
  created_at timestamptz not null default now()
);

create table public.honor_board (
  id uuid primary key default gen_random_uuid(),
  first_name_ar text not null default '',
  first_name_en text not null default '',
  grade_label_ar text not null default '',
  grade_label_en text not null default '',
  achievement_ar text not null default '',
  achievement_en text not null default '',
  photo_url text,
  alt_ar text not null default '',
  alt_en text not null default '',
  consent boolean not null default false,
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.gallery (
  id uuid primary key default gen_random_uuid(),
  album_ar text not null default '',
  album_en text not null default '',
  image_url text not null,
  alt_ar text not null default '',
  alt_en text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table public.results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  term_ar text not null default '',
  term_en text not null default '',
  score numeric(6,2),
  max_score numeric(6,2) not null default 100,
  notes text not null default '',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- ========== FORUMS ==========
create table public.forum_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{1,60}$'),
  name_ar text not null default '',
  name_en text not null default '',
  description_ar text not null default '',
  description_en text not null default '',
  grade_id uuid references public.grades(id) on delete cascade,
  sort int not null default 0
);

create table public.forum_threads (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.forum_categories(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 150),
  author_id uuid,
  author_first_name text not null default '',
  author_grade_id uuid references public.grades(id) on delete set null,
  author_kind text not null default 'student',
  locked boolean not null default false,
  hidden boolean not null default false,
  pinned boolean not null default false,
  post_count int not null default 0,
  created_at timestamptz not null default now(),
  last_post_at timestamptz not null default now()
);

create table public.forum_posts (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.forum_threads(id) on delete cascade,
  body text not null check (char_length(body) between 2 and 4000),
  author_id uuid,
  author_first_name text not null default '',
  author_grade_id uuid references public.grades(id) on delete set null,
  author_kind text not null default 'student',
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.forum_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.forum_posts(id) on delete cascade,
  reporter_id uuid default auth.uid(),
  reason text not null default '' check (char_length(reason) <= 500),
  status text not null default 'open' check (status in ('open','resolved')),
  resolved_by uuid,
  created_at timestamptz not null default now()
);

create table public.blocked_words (
  word text primary key,
  match_mode text not null default 'word' check (match_mode in ('word','contains'))
);

-- ========== SAFETY / ADMIN ==========
create table public.concerns (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'other' check (category in ('bullying','safety','wellbeing','other')),
  message text not null check (char_length(message) between 10 and 4000),
  contact text not null default '' check (char_length(contact) <= 200),
  status text not null default 'new' check (status in ('new','in_progress','closed')),
  created_at timestamptz not null default now()
);

create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 100),
  email text not null check (char_length(email) between 5 and 200),
  subject text not null default '' check (char_length(subject) <= 200),
  message text not null check (char_length(message) between 10 and 4000),
  handled boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  actor_label text not null default '',
  action text not null,
  entity text not null,
  entity_id text,
  summary text not null default '',
  created_at timestamptz not null default now()
);

create table public.super_admin_attempts (
  id uuid primary key default gen_random_uuid(),
  ip text not null default '',
  action text not null default '',
  success boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  message_ar text not null default '',
  message_en text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ========== GRANTS ==========
grant select on public.grades, public.staff, public.classes, public.subjects, public.periods,
  public.timetable_entries, public.site_settings, public.pages, public.posts, public.homework,
  public.resources, public.events, public.exams, public.honor_board, public.gallery,
  public.forum_categories, public.forum_threads, public.forum_posts to anon;
grant select, insert, update, delete on public.grades, public.staff, public.classes, public.subjects,
  public.periods, public.timetable_entries, public.site_settings, public.pages, public.page_versions,
  public.posts, public.homework, public.resources, public.events, public.exams, public.honor_board,
  public.gallery, public.forum_categories, public.forum_threads, public.forum_posts, public.forum_reports,
  public.blocked_words, public.profiles, public.user_roles, public.grade_teachers, public.parent_links,
  public.invite_codes, public.results, public.concerns, public.contact_messages, public.audit_logs,
  public.admin_notifications to authenticated;
grant insert on public.concerns, public.contact_messages to anon;
grant all on all tables in schema public to service_role;

-- ========== HELPER FUNCTIONS ==========
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_approved()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'approved')
$$;

-- Admin rights require a verified second factor (aal2) in the current session.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'admin') and public.is_approved()
    and coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
$$;

create or replace function public.is_teacher()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(auth.uid(), 'teacher') and public.is_approved()
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or public.is_teacher()
$$;

create or replace function public.teaches_grade(_grade_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.grade_teachers where grade_id = _grade_id and user_id = auth.uid())
$$;

create or replace function public.can_edit_class(_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_teacher() and exists (
    select 1 from public.classes c left join public.staff s on s.id = c.supervisor_staff_id
    where c.id = _class_id and (c.owner_id = auth.uid() or s.user_id = auth.uid())
  ))
$$;

create or replace function public.can_edit_subject(_subject_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_teacher() and exists (
    select 1 from public.subjects su left join public.staff s on s.id = su.teacher_staff_id
    where su.id = _subject_id and (public.can_edit_class(su.class_id) or s.user_id = auth.uid())
  ))
$$;

create or replace function public.subject_class_unchanged(_subject_id uuid, _class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.subjects where id = _subject_id and class_id = _class_id)
$$;

create or replace function public.is_my_staff(_staff_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where id = _staff_id and user_id = auth.uid())
$$;

create or replace function public.can_moderate_category(_cat uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_teacher() and exists (
    select 1 from public.forum_categories fc
    where fc.id = _cat and (fc.grade_id is null or public.teaches_grade(fc.grade_id))
  ))
$$;

create or replace function public.can_moderate_thread(_thread uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.forum_threads t where t.id = _thread and public.can_moderate_category(t.category_id))
$$;

create or replace function public.can_post()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.status = 'approved'
      and (p.muted_until is null or p.muted_until < now())
  ) and exists (select 1 from public.user_roles where user_id = auth.uid())
$$;

create or replace function public.is_parent_of(_student uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.parent_links where parent_id = auth.uid() and student_id = _student)
$$;

-- ========== TEXT FILTERS ==========
create or replace function public.normalize_text(t text)
returns text language sql immutable set search_path = public as $$
  select regexp_replace(
    translate(lower(regexp_replace(coalesce(t, ''), '[\u064B-\u0652\u0640]', '', 'g')),
      'أإآٱىةؤئگچڤپ٠١٢٣٤٥٦٧٨٩', 'اااايهويكجفب0123456789'),
    '(.)\1{2,}', '\1', 'g')
$$;

create or replace function public.contains_blocked(t text)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  n text := public.normalize_text(t);
  tok text;
  w record;
begin
  for w in select word from public.blocked_words where match_mode = 'contains' loop
    if position(public.normalize_text(w.word) in n) > 0 then return true; end if;
  end loop;
  for tok in select x from regexp_split_to_table(n, '[^a-z0-9\u0600-\u06FF]+') as x where x <> '' loop
    if exists (
      select 1 from public.blocked_words b
      where b.match_mode = 'word'
        and public.normalize_text(b.word) in (tok, regexp_replace(tok, '^(وال|ال|و|يا)', ''))
    ) then return true; end if;
  end loop;
  return false;
end $$;

create or replace function public.has_contact_info(t text)
returns boolean language sql immutable set search_path = public as $$
  select public.normalize_text(t) ~ '[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+'
      or public.normalize_text(t) ~ '(https?://|www\.)'
      or public.normalize_text(t) ~ '[a-z0-9-]+\.(com|net|org|io|me|iq|info|co|ly|gg|link|xyz|app|dev)([^a-z]|$)'
      or regexp_replace(public.normalize_text(t), '[[:space:]\-\.\(\)]', '', 'g') ~ '\+?[0-9]{7,}'
$$;

-- ========== TRIGGERS: SIGNUP ==========
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_role public.app_role;
  v_code text;
  v_inv_id uuid;
  v_grade uuid;
  v_staff uuid;
  v_first text := left(trim(coalesce(m ->> 'first_name', '')), 60);
  v_last text := left(trim(coalesce(m ->> 'last_name', '')), 80);
begin
  v_role := case m ->> 'requested_role' when 'teacher' then 'teacher'::public.app_role
                                         when 'parent' then 'parent'::public.app_role
                                         else 'student'::public.app_role end;
  select id into v_grade from public.grades where id::text = (m ->> 'grade_id');

  insert into public.profiles (id, first_name, last_name, requested_role, status, grade_id, photo_consent)
  values (new.id, v_first, v_last, v_role, 'pending', v_grade,
          coalesce((m ->> 'photo_consent') = 'true', false));

  if v_role = 'teacher' then
    v_code := upper(trim(coalesce(m ->> 'invite_code', '')));
    if v_code = '' then raise exception 'INVITE_REQUIRED'; end if;
    select id into v_inv_id from public.invite_codes
      where code_hash = encode(extensions.digest(v_code, 'sha256'), 'hex')
        and not revoked and used_by is null and expires_at > now()
      for update;
    if v_inv_id is null then raise exception 'INVITE_INVALID'; end if;
    update public.invite_codes set used_by = new.id, used_at = now() where id = v_inv_id;
    insert into public.staff (user_id, name_ar, name_en, title_ar, title_en, email)
      values (new.id, trim(v_first || ' ' || v_last), trim(v_first || ' ' || v_last), 'مدرّس', 'Teacher', coalesce(new.email, ''))
      returning id into v_staff;
    update public.profiles set status = 'approved', staff_id = v_staff where id = new.id;
    insert into public.user_roles (user_id, role) values (new.id, 'teacher') on conflict do nothing;
  end if;
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Prevent self-escalation on profiles; grant role on approval.
create or replace function public.profiles_guard()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  new.id := old.id;
  new.created_at := old.created_at;
  if public.is_admin() then return new; end if;
  new.requested_role := old.requested_role;
  new.staff_id := old.staff_id;
  if public.is_teacher() and old.id <> auth.uid() and old.requested_role in ('student','parent') then
    return new;
  end if;
  new.status := old.status;
  new.muted_until := old.muted_until;
  new.grade_id := old.grade_id;
  new.class_id := old.class_id;
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function public.profiles_guard();

create or replace function public.profiles_on_approve()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' and old.status is distinct from 'approved'
     and new.requested_role in ('student','parent') then
    insert into public.user_roles (user_id, role) values (new.id, new.requested_role) on conflict do nothing;
  end if;
  return new;
end $$;
create trigger profiles_on_approve after update on public.profiles
  for each row execute function public.profiles_on_approve();

-- ========== TRIGGERS: PAGES VERSIONING ==========
create or replace function public.pages_version()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select trim(first_name || ' ' || last_name) into v_name from public.profiles where id = auth.uid();
  insert into public.page_versions (slug, title_ar, title_en, body_ar, body_en, created_at, created_by, created_by_name)
    values (old.slug, old.title_ar, old.title_en, old.body_ar, old.body_en, old.updated_at, old.updated_by, old.updated_by_name);
  new.slug := old.slug;
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.updated_by_name := coalesce(v_name, new.updated_by_name);
  return new;
end $$;
create trigger pages_version before update on public.pages
  for each row execute function public.pages_version();

-- ========== TRIGGERS: FORUM ==========
create or replace function public.forum_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p record;
  v_kind text;
  v_txt text;
  v_recent int;
  v_locked boolean;
begin
  if auth.uid() is null then return new; end if;
  select * into p from public.profiles where id = auth.uid();
  if p is null or not public.can_post() then raise exception 'NOT_ALLOWED'; end if;
  v_kind := case when public.has_role(auth.uid(), 'admin') then 'admin'
                 when public.has_role(auth.uid(), 'teacher') then 'teacher'
                 when public.has_role(auth.uid(), 'parent') then 'parent'
                 else 'student' end;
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
    if v_kind not in ('admin','teacher') then
      select count(*) into v_recent from public.forum_posts
        where author_id = auth.uid() and created_at > now() - interval '10 minutes';
      if v_recent >= 5 then raise exception 'RATE_LIMIT'; end if;
    end if;
  else
    new.locked := false; new.pinned := false; new.post_count := 0;
    v_txt := new.title;
    if v_kind not in ('admin','teacher') then
      select count(*) into v_recent from public.forum_threads
        where author_id = auth.uid() and created_at > now() - interval '10 minutes';
      if v_recent >= 3 then raise exception 'RATE_LIMIT'; end if;
    end if;
  end if;
  if char_length(trim(coalesce(v_txt, ''))) < 2 then raise exception 'TOO_SHORT'; end if;
  if v_kind not in ('admin','teacher') and public.has_contact_info(v_txt) then raise exception 'CONTACT_INFO'; end if;
  if public.contains_blocked(v_txt) then raise exception 'PROFANITY'; end if;
  return new;
end $$;
create trigger forum_threads_guard before insert on public.forum_threads
  for each row execute function public.forum_guard();
create trigger forum_posts_guard before insert on public.forum_posts
  for each row execute function public.forum_guard();

create or replace function public.forum_after_post()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.forum_threads set post_count = post_count + 1, last_post_at = new.created_at where id = new.thread_id;
  return null;
end $$;
create trigger forum_after_post after insert on public.forum_posts
  for each row execute function public.forum_after_post();

create or replace function public.forum_create_thread(p_category uuid, p_title text, p_body text)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  insert into public.forum_threads (category_id, title) values (p_category, p_title) returning id into v_id;
  insert into public.forum_posts (thread_id, body) values (v_id, p_body);
  return v_id;
end $$;
grant execute on function public.forum_create_thread(uuid, text, text) to authenticated;

-- ========== SPAM GUARD FOR ANON FORMS ==========
create or replace function public.anon_form_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  execute format('select count(*) from public.%I where created_at > now() - interval ''1 minute''', tg_table_name) into v_count;
  if v_count >= 10 then raise exception 'RATE_LIMIT'; end if;
  new.created_at := now();
  return new;
end $$;
create trigger concerns_guard before insert on public.concerns for each row execute function public.anon_form_guard();
create trigger contact_guard before insert on public.contact_messages for each row execute function public.anon_form_guard();

-- ========== INVITE CODES ==========
create or replace function public.create_invite_code(p_label text, p_days int default 14)
returns text language plpgsql security definer set search_path = public, extensions as $$
declare v_code text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN'; end if;
  v_code := 'RYD-' || upper(encode(extensions.gen_random_bytes(3), 'hex')) || '-' || upper(encode(extensions.gen_random_bytes(3), 'hex'));
  insert into public.invite_codes (code_hash, label, created_by, expires_at)
    values (encode(extensions.digest(v_code, 'sha256'), 'hex'), left(coalesce(p_label, ''), 100), auth.uid(),
            now() + make_interval(days => greatest(1, least(coalesce(p_days, 14), 90))));
  return v_code;
end $$;
revoke execute on function public.create_invite_code(text, int) from anon;
grant execute on function public.create_invite_code(text, int) to authenticated;

-- Server-only lookup used by the super-admin route.
create or replace function public.get_user_id_by_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth as $$
  select id from auth.users where lower(email) = lower(trim(p_email)) limit 1
$$;
revoke execute on function public.get_user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.get_user_id_by_email(text) to service_role;

-- ========== RLS ==========
alter table public.grades enable row level security;
alter table public.staff enable row level security;
alter table public.classes enable row level security;
alter table public.subjects enable row level security;
alter table public.periods enable row level security;
alter table public.timetable_entries enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.grade_teachers enable row level security;
alter table public.parent_links enable row level security;
alter table public.invite_codes enable row level security;
alter table public.site_settings enable row level security;
alter table public.pages enable row level security;
alter table public.page_versions enable row level security;
alter table public.posts enable row level security;
alter table public.homework enable row level security;
alter table public.resources enable row level security;
alter table public.events enable row level security;
alter table public.exams enable row level security;
alter table public.honor_board enable row level security;
alter table public.gallery enable row level security;
alter table public.results enable row level security;
alter table public.forum_categories enable row level security;
alter table public.forum_threads enable row level security;
alter table public.forum_posts enable row level security;
alter table public.forum_reports enable row level security;
alter table public.blocked_words enable row level security;
alter table public.concerns enable row level security;
alter table public.contact_messages enable row level security;
alter table public.audit_logs enable row level security;
alter table public.super_admin_attempts enable row level security;
alter table public.admin_notifications enable row level security;

-- Public read tables
create policy "public read" on public.grades for select using (true);
create policy "public read" on public.staff for select using (true);
create policy "public read" on public.classes for select using (true);
create policy "public read" on public.subjects for select using (true);
create policy "public read" on public.periods for select using (true);
create policy "public read" on public.timetable_entries for select using (true);
create policy "public read" on public.site_settings for select using (true);
create policy "public read" on public.pages for select using (true);
create policy "public read" on public.posts for select using (true);
create policy "public read" on public.homework for select using (true);
create policy "public read" on public.resources for select using (true);
create policy "public read" on public.events for select using (true);
create policy "public read" on public.exams for select using (true);
create policy "public read" on public.gallery for select using (true);
create policy "public read" on public.forum_categories for select using (true);
create policy "consented or staff" on public.honor_board for select using (consent or public.is_staff());
create policy "visible or moderator" on public.forum_threads for select using (not hidden or public.can_moderate_category(category_id));
create policy "visible or moderator" on public.forum_posts for select using (not hidden or public.can_moderate_thread(thread_id));

-- Admin-only writes
create policy "admin write" on public.grades for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.site_settings for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.events for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.exams for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.honor_board for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.gallery for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.forum_categories for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin all" on public.blocked_words for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin write" on public.grade_teachers for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "read own" on public.grade_teachers for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin all" on public.invite_codes for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin all" on public.audit_logs for select to authenticated using (public.is_admin());
create policy "admin all" on public.admin_notifications for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin read" on public.super_admin_attempts for select to authenticated using (public.is_admin());

-- Staff
create policy "admin write" on public.staff for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "teacher edits own" on public.staff for update to authenticated
  using (public.is_teacher() and user_id = auth.uid()) with check (user_id = auth.uid());

-- Periods (school-wide time slots): admins and teachers
create policy "staff write" on public.periods for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- Classes
create policy "create in assigned grade" on public.classes for insert to authenticated
  with check (public.is_admin() or (public.is_teacher() and public.teaches_grade(grade_id) and owner_id = auth.uid()));
create policy "edit own class" on public.classes for update to authenticated
  using (public.can_edit_class(id))
  with check (public.is_admin() or public.teaches_grade(grade_id) or owner_id = auth.uid());
create policy "delete own class" on public.classes for delete to authenticated using (public.can_edit_class(id));

-- Subjects
create policy "create in own class" on public.subjects for insert to authenticated with check (public.can_edit_class(class_id));
create policy "edit own subject" on public.subjects for update to authenticated
  using (public.can_edit_subject(id))
  with check (public.can_edit_class(class_id) or (public.is_my_staff(teacher_staff_id) and public.subject_class_unchanged(id, class_id)) or public.subject_class_unchanged(id, class_id) and public.can_edit_subject(id));
create policy "delete own subject" on public.subjects for delete to authenticated using (public.can_edit_class(class_id));

-- Timetable
create policy "edit own timetable" on public.timetable_entries for all to authenticated
  using (public.can_edit_class(class_id)) with check (public.can_edit_class(class_id));

-- Homework / resources
create policy "edit homework" on public.homework for all to authenticated
  using (public.can_edit_subject(subject_id)) with check (public.can_edit_subject(subject_id));
create policy "edit resources" on public.resources for all to authenticated
  using (public.can_edit_class(class_id) or (subject_id is not null and public.can_edit_subject(subject_id)))
  with check (public.can_edit_class(class_id) or (subject_id is not null and public.can_edit_subject(subject_id) and exists (select 1 from public.subjects s where s.id = subject_id and s.class_id = resources.class_id)));

-- Posts (news/announcements)
create policy "admin posts" on public.posts for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "teacher posts" on public.posts for all to authenticated
  using (public.is_teacher() and author_id = auth.uid())
  with check (public.is_teacher() and author_id = auth.uid()
    and (class_id is null or public.can_edit_class(class_id))
    and (subject_id is null or public.can_edit_subject(subject_id))
    and (grade_id is null or public.teaches_grade(grade_id)));

-- Pages: admin all; teachers may edit the safety page only
create policy "admin pages" on public.pages for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "teacher safety" on public.pages for update to authenticated
  using (public.is_teacher() and slug = 'safety') with check (slug = 'safety');
create policy "staff read versions" on public.page_versions for select to authenticated using (public.is_staff());

-- Profiles
create policy "read own or staff" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_staff() or public.is_parent_of(id));
create policy "update own, teacher students, admin all" on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin() or (public.is_teacher() and requested_role in ('student','parent')))
  with check (id = auth.uid() or public.is_admin() or (public.is_teacher() and requested_role in ('student','parent')));
create policy "admin delete" on public.profiles for delete to authenticated using (public.is_admin());

-- Roles: admins manage non-admin roles; admin role only via server-side super admin code
create policy "read own roles" on public.user_roles for select to authenticated using (user_id = auth.uid() or public.is_admin());
create policy "admin manage roles" on public.user_roles for insert to authenticated with check (public.is_admin() and role <> 'admin');
create policy "admin remove roles" on public.user_roles for delete to authenticated using (public.is_admin() and role <> 'admin');

-- Parent links
create policy "read own links" on public.parent_links for select to authenticated
  using (parent_id = auth.uid() or student_id = auth.uid() or public.is_staff());
create policy "admin links" on public.parent_links for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Results: private to student, their parent, and staff
create policy "private results" on public.results for select to authenticated
  using (student_id = auth.uid() or public.is_parent_of(student_id) or public.is_staff());
create policy "teacher results" on public.results for all to authenticated
  using (public.can_edit_subject(subject_id)) with check (public.can_edit_subject(subject_id));

-- Forums
create policy "approved post threads" on public.forum_threads for insert to authenticated with check (public.can_post());
create policy "moderate threads" on public.forum_threads for update to authenticated
  using (public.can_moderate_category(category_id)) with check (public.can_moderate_category(category_id));
create policy "moderate delete threads" on public.forum_threads for delete to authenticated using (public.can_moderate_category(category_id));
create policy "approved post" on public.forum_posts for insert to authenticated with check (public.can_post());
create policy "moderate posts" on public.forum_posts for update to authenticated
  using (public.can_moderate_thread(thread_id)) with check (public.can_moderate_thread(thread_id));
create policy "delete own or moderate" on public.forum_posts for delete to authenticated
  using (author_id = auth.uid() or public.can_moderate_thread(thread_id));
create policy "report" on public.forum_reports for insert to authenticated
  with check (public.is_approved() and reporter_id = auth.uid());
create policy "moderators read reports" on public.forum_reports for select to authenticated
  using (public.is_staff() and exists (select 1 from public.forum_posts p where p.id = post_id and public.can_moderate_thread(p.thread_id)));
create policy "moderators resolve" on public.forum_reports for update to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy "moderators delete" on public.forum_reports for delete to authenticated using (public.is_admin());

-- Concerns & contact: anyone may submit; only admins read
create policy "anyone submits" on public.concerns for insert to anon, authenticated with check (status = 'new');
create policy "admin reads" on public.concerns for select to authenticated using (public.is_admin());
create policy "admin updates" on public.concerns for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes" on public.concerns for delete to authenticated using (public.is_admin());
create policy "anyone submits" on public.contact_messages for insert to anon, authenticated with check (handled = false);
create policy "admin reads" on public.contact_messages for select to authenticated using (public.is_admin());
create policy "admin updates" on public.contact_messages for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes" on public.contact_messages for delete to authenticated using (public.is_admin());

-- Audit trigger function (attached after seeding)
create or replace function public.audit_row()
returns trigger language plpgsql security definer set search_path = public as $$
declare r jsonb; v_label text;
begin
  r := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  select trim(first_name || ' ' || last_name) into v_label from public.profiles where id = auth.uid();
  insert into public.audit_logs (actor_id, actor_label, action, entity, entity_id, summary)
  values (auth.uid(), coalesce(v_label, 'system'), lower(tg_op), tg_table_name,
          coalesce(r ->> 'id', r ->> 'slug', r ->> 'key', r ->> 'user_id', r ->> 'word'),
          left(coalesce(r ->> 'name_ar', r ->> 'title_ar', r ->> 'title', r ->> 'subject_ar', r ->> 'first_name_ar',
                        r ->> 'word', r ->> 'role', r ->> 'label', r ->> 'status', ''), 200));
  return null;
end $$;
