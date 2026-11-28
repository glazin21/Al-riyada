-- Optional normalized relational schema for gradebook & pending account auditing.
-- Row-Level Security (RLS) is enabled on every table.
-- Service role calls in server functions enforce class ownership & term lock rules.

CREATE TABLE IF NOT EXISTS public.gradebook_structures (
  id text PRIMARY KEY,
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  subject_id text NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  structure jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE TABLE IF NOT EXISTS public.student_marks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id text NOT NULL,
  academic_year text NOT NULL DEFAULT '2026-2027',
  grade_id text NOT NULL,
  subject_id text NOT NULL,
  period_id text NOT NULL,
  mark_value numeric,
  crossed_out boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  UNIQUE (student_id, academic_year, grade_id, subject_id, period_id)
);

CREATE TABLE IF NOT EXISTS public.term_locks (
  id text PRIMARY KEY,
  academic_year text NOT NULL,
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  term_group text NOT NULL CHECK (term_group IN ('term1', 'half_year', 'term2')),
  locked boolean NOT NULL DEFAULT false,
  locked_at timestamptz,
  locked_by uuid
);

CREATE TABLE IF NOT EXISTS public.pending_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason text,
  decided_by uuid,
  decided_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.gradebook_structures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.term_locks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pending_decisions ENABLE ROW LEVEL SECURITY;

-- Strict RLS policies: principal/developer read-all; staff/student scoped server-side
DROP POLICY IF EXISTS "staff_read_structures" ON public.gradebook_structures;
CREATE POLICY "staff_read_structures" ON public.gradebook_structures
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = auth.uid() AND r.role IN ('developer', 'principal', 'teacher')
    )
  );

DROP POLICY IF EXISTS "admin_manage_locks" ON public.term_locks;
CREATE POLICY "admin_manage_locks" ON public.term_locks
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = auth.uid() AND r.role IN ('developer', 'principal')
    )
  );

DROP POLICY IF EXISTS "admin_read_pending_decisions" ON public.pending_decisions;
CREATE POLICY "admin_read_pending_decisions" ON public.pending_decisions
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.user_roles r
      WHERE r.user_id = auth.uid() AND r.role IN ('developer', 'principal')
    )
  );
