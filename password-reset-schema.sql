-- Run this in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.password_reset_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  new_password TEXT,  -- admin sets this when approving
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reset_requests_user ON public.password_reset_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_reset_requests_status ON public.password_reset_requests(status);

ALTER TABLE public.password_reset_requests ENABLE ROW LEVEL SECURITY;

-- Anyone can insert their own request
CREATE POLICY "Users can create reset requests" ON public.password_reset_requests
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Users can view their own requests; admin can view all
CREATE POLICY "Users can view own requests" ON public.password_reset_requests
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR auth.jwt() ->> 'email' = 'admin@gmail.com');

-- Only admin can update (approve/reject)
CREATE POLICY "Admin can update requests" ON public.password_reset_requests
  FOR UPDATE TO authenticated
  USING (auth.jwt() ->> 'email' = 'admin@gmail.com');

-- Realtime
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'password_reset_requests') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.password_reset_requests;
  END IF;
END $$;
