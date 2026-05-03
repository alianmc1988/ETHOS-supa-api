CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.invoke_analyze_reflection ()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_url text;
  secret text;
  payload jsonb;
  req_id bigint;
BEGIN
  base_url := NULLIF(trim(both FROM current_setting('app.supabase_url', true)), '');
  secret := NULLIF(trim(both FROM current_setting('app.internal_trigger_secret', true)), '');

  IF base_url IS NULL OR secret IS NULL THEN
    RAISE WARNING 'analyze-reflection invoke skipped: set app.supabase_url and app.internal_trigger_secret';
    RETURN NEW;
  END IF;

  payload := jsonb_build_object(
    'reflection_id',
    NEW.id,
    'user_id',
    NEW.user_id,
    'micro_step_id',
    NEW.micro_step_id,
    'content',
    NEW.content
  );

  SELECT
    net.http_post (
      url := rtrim(base_url, '/') || '/functions/v1/analyze-reflection',
      headers := jsonb_build_object(
        'Content-Type',
        'application/json',
        'x-internal-secret',
        secret
      ),
      body := payload
    ) INTO req_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_reflections_invoke_analyze ON public.reflections;

CREATE TRIGGER tr_reflections_invoke_analyze
AFTER INSERT ON public.reflections FOR EACH ROW
EXECUTE FUNCTION public.invoke_analyze_reflection();
