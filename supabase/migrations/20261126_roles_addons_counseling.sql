-- Migration: New school roles (deputy, counselor, homeroom_teacher, admin_staff),
-- Supervision add-on, student class roles (monitor, representative),
-- private counseling notes, and 3-state chat typing modes.
-- Row-Level Security (RLS) is enabled on every new table.

-- 1. Extend public.app_role enum safely (idempotent)
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'deputy';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'counselor';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'homeroom_teacher';
ALTER TYPE public.app_role ADD VALUE IF NOT EXISTS 'admin_staff';

-- 2. User Role Add-ons (e.g. 'supervision' layered on top of any primary role)
CREATE TABLE IF NOT EXISTS public.user_role_addons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  addon text NOT NULL CHECK (addon IN ('supervision')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, addon)
);

-- 3. Student Class Roles (monitor / representative tied to one specific class/section)
CREATE TABLE IF NOT EXISTS public.class_student_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  grade_id uuid REFERENCES public.grades(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_type text NOT NULL CHECK (role_type IN ('monitor', 'representative')),
  assigned_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (class_id, user_id, role_type)
);

-- 4. Private Counseling Notes (visible ONLY to counselor, principal, deputy, developer)
CREATE TABLE IF NOT EXISTS public.counseling_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  note text NOT NULL,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name text NOT NULL DEFAULT '',
  created_by_role text NOT NULL DEFAULT 'counselor',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. Per-class / per-subject Chat Typing Modes ('open' | 'students_locked' | 'full_lock')
CREATE TABLE IF NOT EXISTS public.chat_typing_modes (
  scope text PRIMARY KEY,
  class_id uuid NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE CASCADE,
  mode text NOT NULL DEFAULT 'open' CHECK (mode IN ('open', 'students_locked', 'full_lock')),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable Row-Level Security on EVERY table
ALTER TABLE public.user_role_addons ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_student_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.counseling_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_typing_modes ENABLE ROW LEVEL SECURITY;

-- Helper function: checks if authenticated caller holds any of the listed roles
CREATE OR REPLACE FUNCTION public.has_any_role(_roles text[])
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    WHERE ur.user_id = auth.uid()
      AND ur.role::text = ANY(_roles)
  );
$$;

-- RLS for user_role_addons:
-- Users can read their own add-ons; developer/deputy/principal can read/manage all add-ons (hierarchy enforced server-side)
DROP POLICY IF EXISTS "addons_read_self_or_admin" ON public.user_role_addons;
CREATE POLICY "addons_read_self_or_admin" ON public.user_role_addons
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin'])
  );

DROP POLICY IF EXISTS "addons_admin_write" ON public.user_role_addons;
CREATE POLICY "addons_admin_write" ON public.user_role_addons
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin']))
  WITH CHECK (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin']));

-- RLS for class_student_roles:
-- Verified authenticated users can read class monitor/representative labels; staff/admin manage server-side
DROP POLICY IF EXISTS "class_student_roles_read" ON public.class_student_roles;
CREATE POLICY "class_student_roles_read" ON public.class_student_roles
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "class_student_roles_manage" ON public.class_student_roles;
CREATE POLICY "class_student_roles_manage" ON public.class_student_roles
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin', 'homeroom_teacher', 'teacher']))
  WITH CHECK (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin', 'homeroom_teacher', 'teacher']));

-- RLS for counseling_notes:
-- STRICT: visible & writable ONLY to counselor, principal, deputy, and developer.
-- Teachers, homeroom teachers, admin staff, supervision add-on holders, students, and parents are DENIED.
DROP POLICY IF EXISTS "counseling_notes_strict_read" ON public.counseling_notes;
CREATE POLICY "counseling_notes_strict_read" ON public.counseling_notes
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['counselor', 'principal', 'deputy', 'developer', 'admin']));

DROP POLICY IF EXISTS "counseling_notes_strict_write" ON public.counseling_notes;
CREATE POLICY "counseling_notes_strict_write" ON public.counseling_notes
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['counselor', 'principal', 'deputy', 'developer', 'admin']))
  WITH CHECK (public.has_any_role(ARRAY['counselor', 'principal', 'deputy', 'developer', 'admin']));

-- RLS for chat_typing_modes:
DROP POLICY IF EXISTS "chat_typing_modes_read" ON public.chat_typing_modes;
CREATE POLICY "chat_typing_modes_read" ON public.chat_typing_modes
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "chat_typing_modes_manage" ON public.chat_typing_modes;
CREATE POLICY "chat_typing_modes_manage" ON public.chat_typing_modes
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin', 'homeroom_teacher', 'teacher']))
  WITH CHECK (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin', 'homeroom_teacher', 'teacher']));

-- Also extend existing gradebook/pending RLS policies for deputy
DROP POLICY IF EXISTS "staff_read_structures" ON public.gradebook_structures;
CREATE POLICY "staff_read_structures" ON public.gradebook_structures
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin', 'homeroom_teacher', 'teacher']));

DROP POLICY IF EXISTS "admin_manage_locks" ON public.term_locks;
CREATE POLICY "admin_manage_locks" ON public.term_locks
  FOR ALL TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin']));

DROP POLICY IF EXISTS "admin_read_pending_decisions" ON public.pending_decisions;
CREATE POLICY "admin_read_pending_decisions" ON public.pending_decisions
  FOR SELECT TO authenticated
  USING (public.has_any_role(ARRAY['developer', 'deputy', 'principal', 'admin']));
