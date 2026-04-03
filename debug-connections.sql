-- Run this in Supabase SQL Editor to diagnose

-- 1. See all connections
SELECT c.id, c.status, c.requester_id, c.receiver_id,
  r.email as requester_email, r.role as requester_role,
  v.email as receiver_email, v.role as receiver_role
FROM public.connections c
LEFT JOIN public.users r ON r.id = c.requester_id
LEFT JOIN public.users v ON v.id = c.receiver_id
ORDER BY c.created_at DESC;

-- 2. See all users with their IDs
SELECT id, email, role, approval_status FROM public.users ORDER BY role;
