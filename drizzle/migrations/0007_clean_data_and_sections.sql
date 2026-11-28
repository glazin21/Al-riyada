-- Migration 0007: Safe schema clean-up and additions
-- 1. Remove room column from subjects and timetable_entries safely if exists
alter table public.subjects drop column if exists room;
alter table public.timetable_entries drop column if exists room;

-- 2. Create sections table for classes (شعب: أ، ب، ج، د، هـ...)
create table if not exists public.class_sections (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes(id) on delete cascade,
  name_ar text not null,
  name_en text not null default '',
  sort int not null default 0,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Index for lookup
create index if not exists idx_class_sections_class on public.class_sections (class_id) where deleted_at is null;

-- Link timetable entries optionally to section
alter table public.timetable_entries add column if not exists section_id uuid references public.class_sections(id) on delete cascade;

-- Link subjects optionally to sections via many-to-many junction table
create table if not exists public.subject_sections (
  subject_id uuid not null references public.subjects(id) on delete cascade,
  section_id uuid not null references public.class_sections(id) on delete cascade,
  primary key (subject_id, section_id)
);

-- Soft-delete column on subjects and class_sections
alter table public.subjects add column if not exists deleted_at timestamptz;

-- Forum student typing toggle per class
alter table public.classes add column if not exists student_typing_enabled boolean not null default true;

-- 3. Row-Level Security: Restrict non-public entities to signed-in, approved users
-- Helper to check if caller is an approved user
create or replace function public.is_approved_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and (status = 'approved' or public.tier_of(auth.uid()) = 5)
  );
$$;

-- Grades: require approved user
drop policy if exists "public read" on public.grades;
create policy "approved user read" on public.grades for select using (public.is_approved_user());

-- Classes: require approved user
drop policy if exists "public read" on public.classes;
create policy "approved user read" on public.classes for select using (public.is_approved_user() and (status = 'approved' or public.can_edit_class(id)));

-- Class sections: RLS
alter table public.class_sections enable row level security;
create policy "approved user read sections" on public.class_sections for select using (public.is_approved_user() and deleted_at is null);
create policy "teacher manage sections" on public.class_sections for all to authenticated using (public.can_edit_class(class_id)) with check (public.can_edit_class(class_id));

-- Subjects: require approved user
drop policy if exists "public read" on public.subjects;
create policy "approved user read" on public.subjects for select using (public.is_approved_user() and deleted_at is null and (status = 'approved' or public.can_edit_subject(id)));

-- Subject sections: RLS
alter table public.subject_sections enable row level security;
create policy "approved user read subject sections" on public.subject_sections for select using (public.is_approved_user());
create policy "teacher manage subject sections" on public.subject_sections for all to authenticated
  using (exists (select 1 from public.subjects s where s.id = subject_id and public.can_edit_subject(s.id)))
  with check (exists (select 1 from public.subjects s where s.id = subject_id and public.can_edit_subject(s.id)));

-- Timetable: only signed in users belonging to the class, its teachers, or VP+
create or replace function public.can_view_class_timetable(_class_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_vp() or (
    public.is_approved_user() and exists (
      select 1 from public.profiles where id = auth.uid() and class_id = _class_id
    )
  ) or public.can_edit_class(_class_id);
$$;

drop policy if exists "public read" on public.timetable_entries;
create policy "class members read timetable" on public.timetable_entries for select using (public.can_view_class_timetable(class_id));

-- Events: require approved user
drop policy if exists "public read" on public.events;
create policy "approved user read" on public.events for select using (public.is_approved_user());

-- Staff: require approved user
drop policy if exists "public read" on public.staff;
create policy "approved user read" on public.staff for select using (public.is_approved_user());

-- Gallery: require approved user
drop policy if exists "public read" on public.gallery;
create policy "approved user read" on public.gallery for select using (public.is_approved_user());

-- Safety page: require approved user to read
drop policy if exists "public read" on public.pages;
create policy "page read access" on public.pages for select using (
  case 
    when slug in ('about', 'rules', 'privacy', 'honor') then true
    else public.is_approved_user()
  end
);

-- 4. Purge Fake Data while preserving developer and real accounts & default structure
delete from public.forum_posts where author_label <> 'Developer' and author_role <> 'developer';
delete from public.forum_threads where title not ilike '%developer%';
delete from public.events;
delete from public.honor_board where consent = false;
delete from public.timetable_entries;
delete from public.classes where name_ar like '%تجريبي%' or slug like '%fake%';
delete from public.staff where email not in ('usualhussen@gmail.com');
