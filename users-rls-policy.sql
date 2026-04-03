-- Run this in Supabase SQL Editor
-- Fixes RLS so admin can read/update/delete all users

-- Drop ALL existing policies on users table
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN SELECT policyname FROM pg_policies WHERE tablename = 'users' AND schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.users', pol.policyname);
  END LOOP;
END $$;

-- Make sure RLS is enabled
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- SELECT: any authenticated user can read all profiles
CREATE POLICY "select_all_authenticated" ON public.users
  FOR SELECT TO authenticated USING (true);

-- INSERT: users can only insert their own row
CREATE POLICY "insert_own" ON public.users
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- UPDATE: users update own row; admin (by email) updates any row
CREATE POLICY "update_own_or_admin" ON public.users
  FOR UPDATE TO authenticated
  USING (
    auth.uid() = id
    OR auth.jwt() ->> 'email' = 'admin@gmail.com'
  );

-- DELETE: only admin can delete
CREATE POLICY "delete_admin_only" ON public.users
  FOR DELETE TO authenticated
  USING (auth.jwt() ->> 'email' = 'admin@gmail.com');

-- Ensure admin row exists in public.users
DO $$
DECLARE
  admin_id UUID;
BEGIN
  SELECT id INTO admin_id FROM auth.users WHERE email = 'admin@gmail.com' LIMIT 1;
  IF admin_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = admin_id) THEN
      INSERT INTO public.users (id, email, full_name, role, approval_status, is_active, is_mentor)
      VALUES (admin_id, 'admin@gmail.com', 'Admin User', 'admin', 'approved', true, false);
    ELSE
      UPDATE public.users SET role = 'admin', approval_status = 'approved' WHERE id = admin_id;
    END IF;
  END IF;
END $$;

-- Fix any users with null roles
UPDATE public.users
SET role = CASE WHEN is_mentor = true THEN 'alumni' ELSE 'student' END
WHERE role IS NULL OR role = '';

-- Fix null approval_status
UPDATE public.users
SET approval_status = 'approved'
WHERE approval_status IS NULL AND role != 'student';
