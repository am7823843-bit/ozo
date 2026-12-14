-- OzoCare Payout Policies, Escrow Cooling Hold, Bank Account Verification & Commission Sync

-- 1. Seed policy defaults into care_payment_config without overwriting existing toggles
UPDATE public.app_settings
SET value = jsonb_build_object(
  'online_payment_enabled', COALESCE((value->'online_payment_enabled')::boolean, false),
  'cashfree_enabled', COALESCE((value->'cashfree_enabled')::boolean, false),
  'razorpay_enabled', COALESCE((value->'razorpay_enabled')::boolean, false),
  'pay_at_clinic_enabled', COALESCE((value->'pay_at_clinic_enabled')::boolean, true),
  'care_commission_pct', COALESCE((value->'care_commission_pct')::numeric, 5),
  'min_payout_threshold', COALESCE((value->'min_payout_threshold')::integer, 500),
  'payout_hold_hours', COALESCE((value->'payout_hold_hours')::integer, 0),
  'teleconsult_prepaid_only', COALESCE((value->'teleconsult_prepaid_only')::boolean, true),
  'require_verified_payout_account', COALESCE((value->'require_verified_payout_account')::boolean, false)
)
WHERE key = 'care_payment_config';

-- 2. Bank-grade security: Reset is_verified whenever a non-admin alters bank/UPI details
CREATE OR REPLACE FUNCTION public.protect_care_doctor_payout_verification()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_is_privileged boolean;
BEGIN
  v_is_privileged := (auth.role() = 'service_role') OR public.is_admin();

  IF NOT v_is_privileged THEN
    IF TG_OP = 'INSERT' THEN
      NEW.is_verified := false;
    ELSIF TG_OP = 'UPDATE' THEN
      IF NEW.preferred_method IS DISTINCT FROM OLD.preferred_method
        OR NEW.account_holder_name IS DISTINCT FROM OLD.account_holder_name
        OR NEW.upi_id IS DISTINCT FROM OLD.upi_id
        OR NEW.bank_name IS DISTINCT FROM OLD.bank_name
        OR NEW.account_number IS DISTINCT FROM OLD.account_number
        OR NEW.ifsc_code IS DISTINCT FROM OLD.ifsc_code
      THEN
        NEW.is_verified := false;
      ELSE
        NEW.is_verified := OLD.is_verified;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgrelid = 'public.care_doctor_payout_accounts'::regclass
      AND tgname = 'trg_protect_care_doctor_payout_verification'
  ) THEN
    CREATE TRIGGER trg_protect_care_doctor_payout_verification
      BEFORE INSERT OR UPDATE ON public.care_doctor_payout_accounts
      FOR EACH ROW
      EXECUTE FUNCTION public.protect_care_doctor_payout_verification();
  END IF;
END $$;

-- 3. Enforce care_payment_config rules server-side on appointment insert
CREATE OR REPLACE FUNCTION public.enforce_care_appointment_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_doc record;
  v_fee integer;
  v_mode text;
  v_is_privileged boolean;
  v_cfg jsonb;
  v_online_enabled boolean;
  v_clinic_enabled boolean;
  v_tele_prepaid boolean;
BEGIN
  SELECT id, consultation_fee, teleconsult_fee
  INTO v_doc
  FROM public.care_doctors
  WHERE id = NEW.doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  v_mode := COALESCE(NEW.consultation_type, NEW.consultation_mode, 'clinic_visit');
  IF v_mode = 'teleconsult' THEN
    v_fee := COALESCE(NULLIF(v_doc.teleconsult_fee, 0), v_doc.consultation_fee, 450);
  ELSE
    v_fee := COALESCE(v_doc.consultation_fee, 500);
  END IF;

  -- Prevent double-booking active slots (ignore abandoned unpaid pending > 15 mins)
  IF EXISTS (
    SELECT 1 FROM public.care_appointments a
    WHERE a.doctor_id = NEW.doctor_id
      AND a.appointment_date = NEW.appointment_date
      AND COALESCE(a.time_slot, a.slot_time) = COALESCE(NEW.time_slot, NEW.slot_time)
      AND a.status IN ('booked', 'in_consultation')
      AND NOT (COALESCE(a.payment_status, '') = 'pending' AND a.created_at < now() - interval '15 minutes')
  ) THEN
    RAISE EXCEPTION 'This time slot is already booked. Please choose another slot.';
  END IF;

  v_is_privileged := (auth.role() = 'service_role') OR public.is_admin();

  IF NOT v_is_privileged THEN
    SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
    v_online_enabled := COALESCE((v_cfg->>'online_payment_enabled')::boolean, false);
    v_clinic_enabled := COALESCE((v_cfg->>'pay_at_clinic_enabled')::boolean, true);
    v_tele_prepaid := COALESCE((v_cfg->>'teleconsult_prepaid_only')::boolean, true);

    NEW.patient_user_id := COALESCE(auth.uid(), NEW.patient_user_id);
    NEW.fee_amount := v_fee;
    NEW.consultation_fee := v_fee;
    NEW.payment_method := COALESCE(NULLIF(NEW.payment_method, ''), 'pay_at_clinic');

    IF NEW.payment_method NOT IN ('pay_at_clinic', 'cashfree', 'razorpay') THEN
      NEW.payment_method := 'pay_at_clinic';
    END IF;

    IF NEW.payment_method IN ('cashfree', 'razorpay') THEN
      IF NOT v_online_enabled THEN
        RAISE EXCEPTION 'Online payment for OzoCare is currently disabled';
      END IF;
      NEW.payment_status := 'pending';
      NEW.payment_gateway := NEW.payment_method;
    ELSE
      IF v_online_enabled THEN
        IF NOT v_clinic_enabled THEN
          RAISE EXCEPTION 'Online prepayment is required for appointments right now';
        END IF;
        IF v_mode = 'teleconsult' AND v_tele_prepaid THEN
          RAISE EXCEPTION 'Online prepayment is required for Video Teleconsultation';
        END IF;
      END IF;
      NEW.payment_status := 'pay_at_clinic';
      NEW.payment_gateway := 'clinic_cash';
    END IF;

    NEW.payment_order_id := NULL;
    NEW.payment_id := NULL;
    NEW.paid_at := NULL;
    NEW.platform_commission_amount := 0;
    NEW.doctor_net_amount := v_fee;
    NEW.payout_status := 'not_applicable';
    NEW.payout_reference := NULL;
    NEW.payout_settled_at := NULL;
    NEW.status := 'booked';
  END IF;

  RETURN NEW;
END;
$fn$;

-- 4. Upgrade request_doctor_payout to enforce verified account + cooling hold window
CREATE OR REPLACE FUNCTION public.request_doctor_payout(p_doctor_note text DEFAULT NULL)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_doctor_id uuid;
  v_acct record;
  v_cfg jsonb;
  v_threshold integer := 500;
  v_hold_hours integer := 0;
  v_require_verified boolean := false;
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

  SELECT value INTO v_cfg
  FROM public.app_settings
  WHERE key = 'care_payment_config';

  v_threshold := COALESCE(NULLIF((v_cfg->>'min_payout_threshold'), '')::integer, 500);
  v_hold_hours := GREATEST(0, COALESCE(NULLIF((v_cfg->>'payout_hold_hours'), '')::integer, 0));
  v_require_verified := COALESCE((v_cfg->>'require_verified_payout_account')::boolean, false);

  IF v_require_verified AND NOT COALESCE(v_acct.is_verified, false) THEN
    RAISE EXCEPTION 'Your payout UPI / Bank account is pending verification by OzoCare Admin';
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

  SELECT
    array_agg(id ORDER BY created_at ASC),
    COALESCE(SUM(COALESCE(doctor_net_amount, COALESCE(fee_amount, consultation_fee, 0))), 0)
  INTO v_apt_ids, v_total_net
  FROM public.care_appointments
  WHERE doctor_id = v_doctor_id
    AND payment_status = 'paid'
    AND status = 'completed'
    AND COALESCE(payout_status, 'unpaid') <> 'settled'
    AND (v_hold_hours = 0 OR COALESCE(paid_at, updated_at, created_at) <= now() - make_interval(hours => v_hold_hours));

  IF v_apt_ids IS NULL OR array_length(v_apt_ids, 1) IS NULL OR v_total_net <= 0 THEN
    IF v_hold_hours > 0 THEN
      RAISE EXCEPTION 'No matured online-paid balance is ready yet (% hour holding window applies after payment)', v_hold_hours;
    END IF;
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
$fn$;

GRANT EXECUTE ON FUNCTION public.request_doctor_payout(text) TO authenticated;

-- 5. Admin RPC: Verify / Unverify a doctor's UPI / Bank payout account
CREATE OR REPLACE FUNCTION public.verify_doctor_payout_account(
  p_doctor_id uuid,
  p_verified boolean DEFAULT true
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  UPDATE public.care_doctor_payout_accounts
  SET is_verified = COALESCE(p_verified, true),
      updated_at = now()
  WHERE doctor_id = p_doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor has not configured a payout account yet';
  END IF;

  RETURN TRUE;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.verify_doctor_payout_account(uuid, boolean) TO authenticated;

-- 6. Admin RPC: Sync unsettled visits for doctors using global default commission %
CREATE OR REPLACE FUNCTION public.sync_unpaid_care_commissions()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_cfg jsonb;
  v_global_pct numeric(5,2);
  v_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
  v_global_pct := COALESCE(NULLIF((v_cfg->>'care_commission_pct'), '')::numeric, 5);

  UPDATE public.care_appointments a
  SET platform_commission_amount = ROUND((COALESCE(a.fee_amount, a.consultation_fee, 0) * v_global_pct) / 100.0)::integer,
      doctor_net_amount = GREATEST(
        0,
        COALESCE(a.fee_amount, a.consultation_fee, 0) - ROUND((COALESCE(a.fee_amount, a.consultation_fee, 0) * v_global_pct) / 100.0)::integer
      )
  FROM public.care_doctors d
  WHERE a.doctor_id = d.id
    AND d.commission_pct IS NULL
    AND a.payment_status = 'paid'
    AND COALESCE(a.payout_status, 'unpaid') <> 'settled';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.sync_unpaid_care_commissions() TO authenticated;
