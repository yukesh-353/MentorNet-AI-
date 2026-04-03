-- Run this in Supabase SQL Editor
-- Restricts messaging to only accepted connections

DROP POLICY IF EXISTS "Users can send messages" ON public.chat_messages;

CREATE POLICY "Users can send messages" ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = sender_id
    AND EXISTS (
      SELECT 1 FROM public.conversations c
      WHERE c.id = conversation_id
      AND (c.participant_1 = auth.uid() OR c.participant_2 = auth.uid())
    )
    AND EXISTS (
      SELECT 1 FROM public.connections cn
      WHERE cn.status = 'accepted'
      AND (
        (cn.requester_id = auth.uid() AND cn.receiver_id = (
          SELECT CASE WHEN c2.participant_1 = auth.uid() THEN c2.participant_2 ELSE c2.participant_1 END
          FROM public.conversations c2 WHERE c2.id = conversation_id
        ))
        OR
        (cn.receiver_id = auth.uid() AND cn.requester_id = (
          SELECT CASE WHEN c2.participant_1 = auth.uid() THEN c2.participant_2 ELSE c2.participant_1 END
          FROM public.conversations c2 WHERE c2.id = conversation_id
        ))
      )
    )
  );
