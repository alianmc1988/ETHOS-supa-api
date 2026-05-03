CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;

CREATE TABLE public.goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.micro_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  goal_id uuid REFERENCES public.goals (id) ON DELETE SET NULL,
  scheduled_for date NOT NULL,
  content text NOT NULL,
  duration_minutes integer NOT NULL DEFAULT 15 CHECK (duration_minutes > 0 AND duration_minutes <= 480),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT micro_steps_one_per_user_per_day UNIQUE (user_id, scheduled_for)
);

CREATE TABLE public.reflections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  micro_step_id uuid REFERENCES public.micro_steps (id) ON DELETE SET NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.ai_analysis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  reflection_id uuid NOT NULL REFERENCES public.reflections (id) ON DELETE CASCADE,
  emotion text NOT NULL,
  intensity numeric NOT NULL CHECK (intensity >= 0::numeric AND intensity <= 1::numeric),
  failure_type text NOT NULL,
  suggested_action text NOT NULL,
  model text,
  analysis_source text NOT NULL CHECK (analysis_source IN ('openai', 'fallback')),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ai_analysis_one_per_reflection UNIQUE (reflection_id)
);

CREATE TABLE public.adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  ai_analysis_id uuid REFERENCES public.ai_analysis (id) ON DELETE SET NULL,
  micro_step_id uuid REFERENCES public.micro_steps (id) ON DELETE SET NULL,
  adjustment_kind text NOT NULL CHECK (
    adjustment_kind IN ('REDUCE', 'CHANGE_TIME', 'INCREASE', 'KEEP')
  ),
  previous_duration_minutes integer,
  next_duration_minutes integer,
  completion_rate numeric,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.idempotency_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  scope text NOT NULL,
  idempotency_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT idempotency_keys_unique UNIQUE (user_id, scope, idempotency_key)
);

CREATE INDEX goals_user_id_created_at_idx ON public.goals (user_id, created_at DESC);

CREATE INDEX micro_steps_user_scheduled_idx ON public.micro_steps (user_id, scheduled_for DESC);

CREATE INDEX micro_steps_user_completed_idx ON public.micro_steps (user_id, completed_at DESC)
WHERE
  completed_at IS NOT NULL;

CREATE INDEX reflections_user_created_idx ON public.reflections (user_id, created_at DESC);

CREATE INDEX ai_analysis_user_created_idx ON public.ai_analysis (user_id, created_at DESC);

CREATE INDEX adjustments_user_created_idx ON public.adjustments (user_id, created_at DESC);

CREATE INDEX idempotency_keys_user_scope_idx ON public.idempotency_keys (user_id, scope);
