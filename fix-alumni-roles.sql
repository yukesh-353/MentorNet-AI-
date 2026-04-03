-- Run this in Supabase SQL Editor

-- Step 1: See current state
SELECT id, email, full_name, role, is_mentor, approval_status FROM public.users ORDER BY created_at DESC;

-- Step 2: Fix null roles using is_mentor flag
UPDATE public.users
SET role = CASE WHEN is_mentor = true THEN 'alumni' ELSE 'student' END
WHERE role IS NULL OR role = '';

-- Step 3: Fix null approval_status
UPDATE public.users
SET approval_status = 'approved'
WHERE approval_status IS NULL;

-- Step 4: Confirm fix
SELECT id, email, role, approval_status FROM public.users ORDER BY created_at DESC;
