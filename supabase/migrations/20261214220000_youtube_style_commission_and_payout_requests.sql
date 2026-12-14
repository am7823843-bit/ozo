-- YouTube-Style Platform Escrow, Dynamic Commission Engine & Doctor Payout Requests

-- 1. Ensure min_payout_threshold exists inside care_payment_config
UPDATE public.app_settings
SET value = jsonb_set(
  COALESCE(value, '{}'::jsonb),
  '{min_payout_threshold}',
  COALESCE(value->'min_payout_threshold', '500'::jsonb),
  true
)
WHERE key = 'care_payment_config';

-- 2. Payout / Withdrawal Requests from Doctors (YouTube AdSense Studio model)
CREATE TABLE IF NOT EXISTS public.care_doctor_payout_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES public.care_doctors(id) ON DELETE CASCADE,
  requested_amount integer NOT NULL CHECK (requested_amount > 0),
  appointment_ids uuid[] NOT NULL,
  payout_method text NOT NULL CHECK (payout_method IN ('upi', 'bank_transfer')),
  payout_destination text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settled', 'rejected', 'cancelled')),
  doctor_note text,
  admin_note text,
  payout_id uuid REFERENCES public.care_doctor_payouts(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_care_doctor_payout_requests_doctor
  ON public.care_doctor_payout_requests (doctor_id, status, created_at DESC);

ALTER TABLE public.care_doctor_payout_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors and admins can view payout requests" ON public.care_doctor_payout_requests;
CREATE POLICY "Doctors and admins can view payout requests"
  ON public.care_doctor_payout_requests
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_requests.doctor_id
        AND d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Admins can update payout requests" ON public.care_doctor_payout_requests;
CREATE POLICY "Admins can update payout requests"
  ON public.care_doctor_payout_requests
  FOR UPDATE
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- 3. Protect admin-only columns on care_doctors (commission_pct & is_verified)
CREATE OR REPLACE FUNCTION public.protect_care_doctor_admin_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_privileged boolean;
BEGIN
  v_is_privileged := (auth.role() = 'service_role') OR public.is_admin();

  IF NOT v_is_privileged THEN
    IF TG_OP = 'INSERT' THEN
      NEW.commission_pct := NULL;
      NEW.is_verified := false;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.commission_pct := OLD.commission_pct;
      NEW.is_verified := OLD.is_verified;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_care_doctor_admin_fields ON public.care_doctors;
CREATE TRIGGER trg_protect_care_doctor_admin_fields
  BEFORE INSERT OR UPDATE ON public.care_doctors
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_care_doctor_admin_fields();

-- 4. Doctor RPC: Request Withdrawal (YouTube-style threshold payout request)
CREATE OR REPLACE FUNCTION public.request_doctor_payout(p_doctor_note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doctor_id uuid;
  v_acct record;
  v_cfg jsonb;
  v_threshold integer := 500;
  v_apt_ids uuid[];
  v_total_net integer := 0;
  v_method text;
  v_dest text;
  v_req_id uuid;
BEGIN
  SELECT id INTO v_doctor_id
  FROM public.care_doctors
  WHERE user_id = auth.uid()
  LIMIT 1;

  IF v_doctor_id IS NULL THEN
    RAISE EXCEPTION 'Doctor profile not found for your account';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.care_doctor_payout_requests
    WHERE doctor_id = v_doctor_id AND status = 'pending'
  ) THEN
    RAISE EXCEPTION 'You already have a pending payout request awaiting Admin UTR settlement';
  END IF;

  SELECT * INTO v_acct
  FROM public.care_doctor_payout_accounts
  WHERE doctor_id = v_doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Please save your UPI ID or Bank Account before requesting payout';
  END IF;

  v_method := COALESCE(v_acct.preferred_method, 'upi');
  IF v_method = 'upi' THEN
    IF NULLIF(trim(COALESCE(v_acct.upi_id, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Please enter a valid UPI ID in your payout account settings';
    END IF;
    v_dest := trim(v_acct.upi_id);
  ELSE
    IF NULLIF(trim(COALESCE(v_acct.account_number, '')), '') IS NULL
       OR NULLIF(trim(COALESCE(v_acct.ifsc_code, '')), '') IS NULL THEN
      RAISE EXCEPTION 'Please complete Bank Account Number and IFSC code before requesting payout';
    END IF;
    v_dest := trim(COALESCE(v_acct.bank_name, 'Bank')) || ' ••' || right(trim(v_acct.account_number), 4) || ' (' || trim(v_acct.ifsc_code) || ')';
  END IF;

  SELECT value INTO v_cfg
  FROM public.app_settings
  WHERE key = 'care_payment_config';

  v_threshold := COALESCE(NULLIF((v_cfg->>'min_payout_threshold'), '')::integer, 500);

  SELECT
    array_agg(id ORDER BY created_at ASC),
    COALESCE(SUM(COALESCE(doctor_net_amount, COALESCE(fee_amount, consultation_fee, 0))), 0)
  INTO v_apt_ids, v_total_net
  FROM public.care_appointments
  WHERE doctor_id = v_doctor_id
    AND payment_status = 'paid'
    AND status = 'completed'
    AND COALESCE(payout_status, 'unpaid') <> 'settled';

  IF v_apt_ids IS NULL OR array_length(v_apt_ids, 1) IS NULL OR v_total_net <= 0 THEN
    RAISE EXCEPTION 'No completed online-paid balance is ready for withdrawal yet';
  END IF;

  IF v_total_net < v_threshold THEN
    RAISE EXCEPTION 'Minimum withdrawal threshold is ₹% (your ready balance is ₹%)', v_threshold, v_total_net;
  END IF;

  INSERT INTO public.care_doctor_payout_requests (
    doctor_id,
    requested_amount,
    appointment_ids,
    payout_method,
    payout_destination,
    status,
    doctor_note
  )
  VALUES (
    v_doctor_id,
    v_total_net,
    v_apt_ids,
    v_method,
    v_dest,
    'pending',
    NULLIF(trim(COALESCE(p_doctor_note, '')), '')
  )
  RETURNING id INTO v_req_id;

  RETURN v_req_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.request_doctor_payout(text) TO authenticated;

-- 5. Update settle_doctor_payout to also close matching pending payout requests
CREATE OR REPLACE FUNCTION public.settle_doctor_payout(
  p_doctor_id uuid,
  p_appointment_ids uuid[],
  p_payout_method text,
  p_payout_destination text,
  p_utr_reference text,
  p_notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gross integer := 0;
  v_comm integer := 0;
  v_net integer := 0;
  v_matched_count integer := 0;
  v_payout_id uuid;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required to settle doctor payouts';
  END IF;

  IF p_appointment_ids IS NULL OR array_length(p_appointment_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one appointment to settle';
  END IF;

  IF NULLIF(trim(p_utr_reference), '') IS NULL THEN
    RAISE EXCEPTION 'UTR / Transaction Reference is required';
  END IF;

  SELECT
    COUNT(*),
    COALESCE(SUM(COALESCE(fee_amount, consultation_fee, 0)), 0),
    COALESCE(SUM(COALESCE(platform_commission_amount, 0)), 0),
    COALESCE(SUM(COALESCE(doctor_net_amount, COALESCE(fee_amount, consultation_fee, 0))), 0)
  INTO v_matched_count, v_gross, v_comm, v_net
  FROM public.care_appointments
  WHERE id = ANY(p_appointment_ids)
    AND doctor_id = p_doctor_id
    AND payment_status = 'paid'
    AND status = 'completed'
    AND payout_status = 'unpaid';

  IF v_matched_count <> array_length(p_appointment_ids, 1) THEN
    RAISE EXCEPTION 'Some selected appointments are not eligible (must be online paid, completed, and unpaid payout)';
  END IF;

  INSERT INTO public.care_doctor_payouts (
    doctor_id,
    appointment_ids,
    gross_amount,
    commission_amount,
    net_payout_amount,
    payout_method,
    payout_destination,
    utr_reference,
    notes,
    settled_by
  )
  VALUES (
    p_doctor_id,
    p_appointment_ids,
    v_gross,
    v_comm,
    v_net,
    p_payout_method,
    p_payout_destination,
    trim(p_utr_reference),
    NULLIF(trim(COALESCE(p_notes, '')), ''),
    auth.uid()
  )
  RETURNING id INTO v_payout_id;

  UPDATE public.care_appointments
  SET payout_status = 'settled',
      payout_reference = trim(p_utr_reference),
      payout_settled_at = now()
  WHERE id = ANY(p_appointment_ids);

  UPDATE public.care_doctor_payout_requests
  SET status = 'settled',
      payout_id = v_payout_id,
      admin_note = NULLIF(trim(COALESCE(p_notes, '')), ''),
      processed_at = now()
  WHERE doctor_id = p_doctor_id
    AND status = 'pending';

  RETURN v_payout_id;
END;
$$;

-- 6. Admin RPC: Set / Increase / Decrease / Reset a doctor's custom commission %
-- Optionally recalculate unsettled online-paid visits immediately
CREATE OR REPLACE FUNCTION public.update_doctor_commission_rate(
  p_doctor_id uuid,
  p_commission_pct numeric DEFAULT NULL,
  p_apply_to_unpaid boolean DEFAULT false
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_effective_pct numeric(5,2);
  v_cfg jsonb;
  v_updated_apts integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF p_commission_pct IS NOT NULL AND (p_commission_pct < 0 OR p_commission_pct > 90) THEN
    RAISE EXCEPTION 'Commission percentage must be between 0 and 90';
  END IF;

  UPDATE public.care_doctors
  SET commission_pct = p_commission_pct
  WHERE id = p_doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  IF p_apply_to_unpaid THEN
    IF p_commission_pct IS NOT NULL THEN
      v_effective_pct := p_commission_pct;
    ELSE
      SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
      v_effective_pct := COALESCE(NULLIF((v_cfg->>'care_commission_pct'), '')::numeric, 5);
    END IF;

    UPDATE public.care_appointments
    SET platform_commission_amount = ROUND((COALESCE(fee_amount, consultation_fee, 0) * v_effective_pct) / 100.0)::integer,
        doctor_net_amount = GREATEST(
          0,
          COALESCE(fee_amount, consultation_fee, 0) - ROUND((COALESCE(fee_amount, consultation_fee, 0) * v_effective_pct) / 100.0)::integer
        )
    WHERE doctor_id = p_doctor_id
      AND payment_status = 'paid'
      AND COALESCE(payout_status, 'unpaid') <> 'settled';

    GET DIAGNOSTICS v_updated_apts = ROW_COUNT;
  END IF;

  RETURN v_updated_apts;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_doctor_commission_rate(uuid, numeric, boolean) TO authenticated;

-- 7. Admin RPC: Adjust commission % on a single unsettled online-paid appointment
CREATE OR REPLACE FUNCTION public.adjust_care_appointment_commission(
  p_appointment_id uuid,
  p_commission_pct numeric
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fee integer;
  v_comm integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF p_commission_pct IS NULL OR p_commission_pct < 0 OR p_commission_pct > 90 THEN
    RAISE EXCEPTION 'Commission percentage must be between 0 and 90';
  END IF;

  SELECT COALESCE(fee_amount, consultation_fee, 0)
  INTO v_fee
  FROM public.care_appointments
  WHERE id = p_appointment_id
    AND payment_status = 'paid'
    AND COALESCE(payout_status, 'unpaid') <> 'settled';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only unsettled online-paid appointments can be adjusted';
  END IF;

  v_comm := ROUND((v_fee * p_commission_pct) / 100.0)::integer;

  UPDATE public.care_appointments
  SET platform_commission_amount = v_comm,
      doctor_net_amount = GREATEST(0, v_fee - v_comm)
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.adjust_care_appointment_commission(uuid, numeric) TO authenticated;

-- 8. Admin RPC: Reject a doctor payout request (without deleting history)
CREATE OR REPLACE FUNCTION public.reject_doctor_payout_request(
  p_request_id uuid,
  p_admin_note text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  UPDATE public.care_doctor_payout_requests
  SET status = 'rejected',
      admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
      processed_at = now()
  WHERE id = p_request_id
    AND status = 'pending';

  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reject_doctor_payout_request(uuid, text) TO authenticated;
