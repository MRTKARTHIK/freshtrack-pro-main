-- ============================================================
-- Demo bootstrap: allow the *first* user to promote themselves to manager
-- ============================================================

CREATE OR REPLACE FUNCTION public.bootstrap_manager()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid;
  already_has_privileged boolean;
BEGIN
  uid := auth.uid();
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  -- If any admin/manager already exists, do not allow self-promotion.
  SELECT EXISTS(
    SELECT 1 FROM public.user_roles
    WHERE role IN ('admin', 'manager')
  ) INTO already_has_privileged;

  IF already_has_privileged THEN
    RETURN false;
  END IF;

  -- Replace current user's roles with manager for easy demo editing.
  DELETE FROM public.user_roles WHERE user_id = uid;
  INSERT INTO public.user_roles (user_id, role)
  VALUES (uid, 'manager')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN true;
END;
$$;

-- Allow authenticated users to call the RPC (the function itself decides eligibility).
REVOKE ALL ON FUNCTION public.bootstrap_manager() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.bootstrap_manager() TO authenticated;

-- Ensure PostgREST picks up the new function quickly.
NOTIFY pgrst, 'reload schema';
