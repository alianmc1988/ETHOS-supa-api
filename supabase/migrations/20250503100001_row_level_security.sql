ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.micro_steps ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reflections ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.ai_analysis ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.adjustments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY goals_select_own ON public.goals FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY goals_insert_own ON public.goals FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY goals_update_own ON public.goals FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY goals_delete_own ON public.goals FOR DELETE USING (auth.uid () = user_id);

CREATE POLICY micro_steps_select_own ON public.micro_steps FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY micro_steps_insert_own ON public.micro_steps FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY micro_steps_update_own ON public.micro_steps FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY micro_steps_delete_own ON public.micro_steps FOR DELETE USING (auth.uid () = user_id);

CREATE POLICY reflections_select_own ON public.reflections FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY reflections_insert_own ON public.reflections FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY reflections_update_own ON public.reflections FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY reflections_delete_own ON public.reflections FOR DELETE USING (auth.uid () = user_id);

CREATE POLICY ai_analysis_select_own ON public.ai_analysis FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY ai_analysis_insert_own ON public.ai_analysis FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY ai_analysis_update_own ON public.ai_analysis FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY ai_analysis_delete_own ON public.ai_analysis FOR DELETE USING (auth.uid () = user_id);

CREATE POLICY adjustments_select_own ON public.adjustments FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY adjustments_insert_own ON public.adjustments FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY adjustments_update_own ON public.adjustments FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY adjustments_delete_own ON public.adjustments FOR DELETE USING (auth.uid () = user_id);

CREATE POLICY idempotency_keys_select_own ON public.idempotency_keys FOR SELECT USING (auth.uid () = user_id);

CREATE POLICY idempotency_keys_insert_own ON public.idempotency_keys FOR INSERT
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY idempotency_keys_update_own ON public.idempotency_keys FOR UPDATE USING (auth.uid () = user_id)
WITH
  CHECK (auth.uid () = user_id);

CREATE POLICY idempotency_keys_delete_own ON public.idempotency_keys FOR DELETE USING (auth.uid () = user_id);
