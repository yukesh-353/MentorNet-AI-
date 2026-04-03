-- Run this in Supabase SQL Editor

CREATE TABLE IF NOT EXISTS public.video_calls (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id TEXT NOT NULL UNIQUE,
  caller_id UUID NOT NULL,
  callee_id UUID NOT NULL,
  status TEXT NOT NULL DEFAULT 'ringing' CHECK (status IN ('ringing', 'active', 'ended', 'rejected')),
  offer JSONB,
  answer JSONB,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.video_ice_candidates (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  room_id TEXT NOT NULL,
  sender_id UUID NOT NULL,
  candidate JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_video_calls_room ON public.video_calls(room_id);
CREATE INDEX IF NOT EXISTS idx_video_calls_callee ON public.video_calls(callee_id);
CREATE INDEX IF NOT EXISTS idx_ice_room ON public.video_ice_candidates(room_id);

ALTER TABLE public.video_calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_ice_candidates ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can manage their calls" ON public.video_calls;
DROP POLICY IF EXISTS "Users can manage ice candidates" ON public.video_ice_candidates;

CREATE POLICY "Users can manage their calls" ON public.video_calls
  FOR ALL TO authenticated
  USING (auth.uid() = caller_id OR auth.uid() = callee_id)
  WITH CHECK (auth.uid() = caller_id OR auth.uid() = callee_id);

CREATE POLICY "Users can manage ice candidates" ON public.video_ice_candidates
  FOR ALL TO authenticated USING (true) WITH CHECK (true);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'video_calls') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.video_calls;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'video_ice_candidates') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.video_ice_candidates;
  END IF;
END $$;
