-- Enable exact paise-level (2 decimal place) commission & payout splits across OzoCare

-- 1. Upgrade money columns from integer to numeric(10,2)
ALTER TABLE public.care_appointments
  ALTER COLUMN fee_amount TYPE numeric(10,2) USING COALESCE(fee_amount, 0)::numeric(10,2),
  ALTER COLUMN consultation_fee TYPE numeric(10,2) USING COALESCE(consultation_fee, 0)::numeric(10,2),
  ALTER COLUMN platform_commission_amount TYPE numeric(10,2) USING COALESCE(platform_commission_amount, 0)::numeric(10,2),
  ALTER COLUMN doctor_net_amount TYPE numeric(10,2) USING COALESCE(doctor_net_amount, 0)::numeric(10,2);

ALTER TABLE public.care_doctor_payouts
  ALTER COLUMN gross_amount TYPE numeric(10,2) USING COALESCE(gross_amount, 0)::numeric(10,2),
  ALTER COLUMN commission_amount TYPE numeric(10,2) USING COALESCE(commission_amount, 0)::numeric(10,2),
  ALTER COLUMN net_payout_amount TYPE numeric(10,2) USING COALESCE(net_payout_amount, 0)::numeric(10,2);

ALTER TABLE public.care_doctor_payout_requests
  ALTER COLUMN requested_amount TYPE numeric(10,2) USING requested_amount::numeric(10,2);

-- 2. Enforce appointment fee variable with numeric(10,2) inside insert trigger
CREATE OR REPLACE FUNCTION public.enforce_care_appointment_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_doc record;
  v_fee numeric(10,2);
  v_mode text;
  v_is_privileged boolean;
  v_cfg jsonb;
  v_features jsonb;
  v_has_pro boolean := false;
  v_month_count integer := 0;
  v_monthly_limit integer := 30;
  v_online_enabled boolean;
  v_clinic_enabled boolean;
  v_tele_prepaid boolean;
  v_slot_text text;
  v_is_session_booking boolean := false;
  v_is_evening boolean := false;
  v_video_same_as_clinic boolean := true;
  v_max_tokens integer := 0;
  v_session_count integer := 0;
  v_next_token integer := 1;
BEGIN
  SELECT id, consultation_fee, teleconsult_fee, timing_slots, reception_desk_expires_at
  INTO v_doc
  FROM public.care_doctors
  WHERE id = NEW.doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.doctor_id::text || ':' || COALESCE(NEW.appointment_date::text, '')));

  SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
  v_features := COALESCE(v_cfg->'clinic_pro_features', '{}'::jsonb);
  v_has_pro := (v_doc.reception_desk_expires_at IS NOT NULL AND v_doc.reception_desk_expires_at > now());

  v_mode := COALESCE(NULLIF(NEW.consultation_type, ''), NULLIF(NEW.consultation_mode, ''), 'clinic_visit');
  NEW.consultation_type := v_mode;
  NEW.consultation_mode := v_mode;

  v_is_privileged := (auth.role() = 'service_role') OR public.is_admin();

  IF NOT v_is_privileged THEN
    IF NOT v_has_pro AND COALESCE((v_features->>'require_pro_for_in_clinic')::boolean, true) = true AND v_mode = 'clinic_visit' THEN
      RAISE EXCEPTION 'In-Clinic OPD visits are locked for this doctor until OzoCare Clinic Pro is active. Please choose Video Consultation.';
    END IF;

    IF NOT v_has_pro AND COALESCE((v_features->>'free_tier_quota_enabled')::boolean, true) = true THEN
      v_monthly_limit := GREATEST(1, COALESCE(NULLIF(v_features->>'free_tier_monthly_limit', '')::integer, 30));
      v_month_count := public.get_doctor_monthly_booking_count(v_doc.id);
      IF v_month_count >= v_monthly_limit THEN
        RAISE EXCEPTION 'This doctor has reached the monthly free booking limit (% bookings/month).', v_monthly_limit;
      END IF;
    END IF;
  END IF;

  IF v_mode = 'teleconsult' THEN
    IF COALESCE((v_doc.timing_slots->>'video_enabled')::boolean, true) = false THEN
      RAISE EXCEPTION 'Video consultation is currently disabled by this doctor.';
    END IF;
    v_fee := COALESCE(NULLIF(v_doc.teleconsult_fee, 0), v_doc.consultation_fee, 450)::numeric(10,2);
  ELSE
    v_fee := COALESCE(v_doc.consultation_fee, 500)::numeric(10,2);
  END IF;

  v_slot_text := COALESCE(NEW.time_slot, NEW.slot_time, '');
  v_is_session_booking := (v_slot_text ~* '^(Morning|Evening|Afternoon|Night|Video|Clinic)');
  v_video_same_as_clinic := COALESCE((v_doc.timing_slots->>'video_same_as_clinic')::boolean, true);

  IF v_is_session_booking THEN
    v_is_evening := (v_slot_text ~* 'evening|night');

    IF v_mode = 'teleconsult' AND NOT v_video_same_as_clinic THEN
      IF v_is_evening THEN
        v_max_tokens := COALESCE(NULLIF((v_doc.timing_slots->>'video_evening_max_tokens'), '')::integer, 0);
      ELSE
        v_max_tokens := COALESCE(NULLIF((v_doc.timing_slots->>'video_morning_max_tokens'), '')::integer, 0);
      END IF;

      IF v_max_tokens > 0 THEN
        SELECT COUNT(*)
        INTO v_session_count
        FROM public.care_appointments a
        WHERE a.doctor_id = NEW.doctor_id
          AND a.appointment_date = NEW.appointment_date
          AND COALESCE(a.consultation_type, a.consultation_mode, 'clinic_visit') = 'teleconsult'
          AND a.status IN ('booked', 'in_consultation', 'completed')
          AND NOT (COALESCE(a.payment_status, '') = 'pending' AND a.created_at < now() - interval '15 minutes')
          AND (
            (v_is_evening AND COALESCE(a.time_slot, a.slot_time, '') ~* 'evening|night')
            OR (NOT v_is_evening AND NOT (COALESCE(a.time_slot, a.slot_time, '') ~* 'evening|night'))
          );

        IF v_session_count >= v_max_tokens THEN
          RAISE EXCEPTION 'This video session is full for the selected date (%/% tokens booked). Please choose another session or date.', v_session_count, v_max_tokens;
        END IF;
      END IF;
    ELSE
      IF v_is_evening THEN
        v_max_tokens := COALESCE(NULLIF((v_doc.timing_slots->>'evening_max_tokens'), '')::integer, 0);
      ELSE
        v_max_tokens := COALESCE(NULLIF((v_doc.timing_slots->>'morning_max_tokens'), '')::integer, 0);
      END IF;

      IF v_max_tokens > 0 THEN
        SELECT COUNT(*)
        INTO v_session_count
        FROM public.care_appointments a
        WHERE a.doctor_id = NEW.doctor_id
          AND a.appointment_date = NEW.appointment_date
          AND (
            NOT v_video_same_as_clinic AND COALESCE(a.consultation_type, a.consultation_mode, 'clinic_visit') <> 'teleconsult'
            OR v_video_same_as_clinic
          )
          AND a.status IN ('booked', 'in_consultation', 'completed')
          AND NOT (COALESCE(a.payment_status, '') = 'pending' AND a.created_at < now() - interval '15 minutes')
          AND (
            (v_is_evening AND COALESCE(a.time_slot, a.slot_time, '') ~* 'evening|night')
            OR (NOT v_is_evening AND NOT (COALESCE(a.time_slot, a.slot_time, '') ~* 'evening|night'))
          );

        IF v_session_count >= v_max_tokens THEN
          RAISE EXCEPTION 'This OPD session is full for the selected date (%/% tokens booked). Please choose another session or date.', v_session_count, v_max_tokens;
        END IF;
      END IF;
    END IF;
  ELSE
    IF EXISTS (
      SELECT 1 FROM public.care_appointments a
      WHERE a.doctor_id = NEW.doctor_id
        AND a.appointment_date = NEW.appointment_date
        AND COALESCE(a.time_slot, a.slot_time) = v_slot_text
        AND a.status IN ('booked', 'in_consultation')
        AND NOT (COALESCE(a.payment_status, '') = 'pending' AND a.created_at < now() - interval '15 minutes')
    ) THEN
      RAISE EXCEPTION 'This time slot is already booked. Please choose another slot.';
    END IF;
  END IF;

  SELECT COALESCE(MAX(a.token_number), 0) + 1
  INTO v_next_token
  FROM public.care_appointments a
  WHERE a.doctor_id = NEW.doctor_id
    AND a.appointment_date = NEW.appointment_date
    AND a.status IN ('booked', 'in_consultation', 'completed');

  NEW.token_number := v_next_token;

  IF NOT v_is_privileged THEN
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
$function$;

-- 3. Update single-appointment commission override to paise precision
CREATE OR REPLACE FUNCTION public.adjust_care_appointment_commission(p_appointment_id uuid, p_commission_pct numeric)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_fee numeric(10,2);
  v_comm numeric(10,2);
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF p_commission_pct IS NULL OR p_commission_pct < 0 OR p_commission_pct > 90 THEN
    RAISE EXCEPTION 'Commission percentage must be between 0 and 90';
  END IF;

  SELECT COALESCE(fee_amount, consultation_fee, 0)::numeric(10,2)
  INTO v_fee
  FROM public.care_appointments
  WHERE id = p_appointment_id
    AND payment_status = 'paid'
    AND COALESCE(payout_status, 'unpaid') <> 'settled';

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only unsettled online-paid appointments can be adjusted';
  END IF;

  v_comm := ROUND((v_fee * p_commission_pct) / 100.0, 2);

  UPDATE public.care_appointments
  SET platform_commission_amount = v_comm,
      doctor_net_amount = GREATEST(0, ROUND(v_fee - v_comm, 2))
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$function$;

-- 4. Update global sync RPC to paise precision (respecting Clinic Pro reduced commission when active)
CREATE OR REPLACE FUNCTION public.sync_unpaid_care_commissions()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_cfg jsonb;
  v_features jsonb;
  v_global_pct numeric(5,2);
  v_pro_enabled boolean;
  v_pro_pct numeric(5,2);
  v_count integer := 0;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
  v_features := COALESCE(v_cfg->'clinic_pro_features', '{}'::jsonb);
  v_global_pct := COALESCE(NULLIF((v_cfg->>'care_commission_pct'), '')::numeric, 5);
  v_pro_enabled := COALESCE((v_features->>'pro_reduced_commission_enabled')::boolean, true);
  v_pro_pct := COALESCE(NULLIF((v_features->>'pro_commission_pct'), '')::numeric, 2);

  UPDATE public.care_appointments a
  SET platform_commission_amount = ROUND(
        (COALESCE(a.fee_amount, a.consultation_fee, 0) * (
          CASE
            WHEN v_pro_enabled AND d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
            THEN v_pro_pct
            ELSE v_global_pct
          END
        )) / 100.0,
        2
      ),
      doctor_net_amount = GREATEST(
        0,
        ROUND(
          COALESCE(a.fee_amount, a.consultation_fee, 0) - ROUND(
            (COALESCE(a.fee_amount, a.consultation_fee, 0) * (
              CASE
                WHEN v_pro_enabled AND d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
                THEN v_pro_pct
                ELSE v_global_pct
              END
            )) / 100.0,
            2
          ),
          2
        )
      )
  FROM public.care_doctors d
  WHERE a.doctor_id = d.id
    AND d.commission_pct IS NULL
    AND a.payment_status = 'paid'
    AND COALESCE(a.payout_status, 'unpaid') <> 'settled';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$function$;

-- 5. Update per-doctor commission override RPC to paise precision
CREATE OR REPLACE FUNCTION public.update_doctor_commission_rate(
  p_doctor_id uuid,
  p_commission_pct numeric DEFAULT NULL::numeric,
  p_apply_to_unpaid boolean DEFAULT false
)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_effective_pct numeric(5,2);
  v_cfg jsonb;
  v_features jsonb;
  v_has_pro boolean := false;
  v_expires_at timestamptz;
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
  WHERE id = p_doctor_id
  RETURNING reception_desk_expires_at INTO v_expires_at;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  IF p_apply_to_unpaid THEN
    IF p_commission_pct IS NOT NULL THEN
      v_effective_pct := p_commission_pct;
    ELSE
      SELECT value INTO v_cfg FROM public.app_settings WHERE key = 'care_payment_config';
      v_features := COALESCE(v_cfg->'clinic_pro_features', '{}'::jsonb);
      v_has_pro := (v_expires_at IS NOT NULL AND v_expires_at > now());
      IF v_has_pro AND COALESCE((v_features->>'pro_reduced_commission_enabled')::boolean, true) THEN
        v_effective_pct := COALESCE(NULLIF((v_features->>'pro_commission_pct'), '')::numeric, 2);
      ELSE
        v_effective_pct := COALESCE(NULLIF((v_cfg->>'care_commission_pct'), '')::numeric, 5);
      END IF;
    END IF;

    UPDATE public.care_appointments
    SET platform_commission_amount = ROUND((COALESCE(fee_amount, consultation_fee, 0) * v_effective_pct) / 100.0, 2),
        doctor_net_amount = GREATEST(
          0,
          ROUND(
            COALESCE(fee_amount, consultation_fee, 0) - ROUND((COALESCE(fee_amount, consultation_fee, 0) * v_effective_pct) / 100.0, 2),
            2
          )
        )
    WHERE doctor_id = p_doctor_id
      AND payment_status = 'paid'
      AND COALESCE(payout_status, 'unpaid') <> 'settled';

    GET DIAGNOSTICS v_updated_apts = ROW_COUNT;
  END IF;

  RETURN v_updated_apts;
END;
$function$;

-- 6. Update request_doctor_payout RPC to numeric(10,2)
CREATE OR REPLACE FUNCTION public.request_doctor_payout(p_doctor_note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_doctor_id uuid;
  v_acct record;
  v_cfg jsonb;
  v_threshold numeric(10,2) := 500;
  v_hold_hours integer := 0;
  v_require_verified boolean := false;
  v_apt_ids uuid[];
  v_total_net numeric(10,2) := 0;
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

  v_threshold := COALESCE(NULLIF((v_cfg->>'min_payout_threshold'), '')::numeric, 500);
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
    ROUND(COALESCE(SUM(COALESCE(doctor_net_amount, COALESCE(fee_amount, consultation_fee, 0))), 0), 2)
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
$function$;

-- 7. Update settle_doctor_payout RPC to numeric(10,2)
CREATE OR REPLACE FUNCTION public.settle_doctor_payout(
  p_doctor_id uuid,
  p_appointment_ids uuid[],
  p_payout_method text,
  p_payout_destination text,
  p_utr_reference text,
  p_notes text DEFAULT NULL::text
)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_gross numeric(10,2) := 0;
  v_comm numeric(10,2) := 0;
  v_net numeric(10,2) := 0;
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
    ROUND(COALESCE(SUM(COALESCE(fee_amount, consultation_fee, 0)), 0), 2),
    ROUND(COALESCE(SUM(COALESCE(platform_commission_amount, 0)), 0), 2),
    ROUND(COALESCE(SUM(COALESCE(doctor_net_amount, COALESCE(fee_amount, consultation_fee, 0))), 0), 2)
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
$function$;

-- Re-assert strict EXECUTE grants
REVOKE ALL ON FUNCTION public.adjust_care_appointment_commission(uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_doctor_payout(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.settle_doctor_payout(uuid, uuid[], text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sync_unpaid_care_commissions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_doctor_commission_rate(uuid, numeric, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.adjust_care_appointment_commission(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_doctor_payout(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_doctor_payout(uuid, uuid[], text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_unpaid_care_commissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_doctor_commission_rate(uuid, numeric, boolean) TO authenticated;

-- 8. Backfill existing unsettled online-paid appointments to exact paise precision
WITH cfg AS (
  SELECT
    COALESCE(NULLIF((value->>'care_commission_pct'), '')::numeric, 5) AS global_pct,
    COALESCE((value->'clinic_pro_features'->>'pro_reduced_commission_enabled')::boolean, true) AS pro_enabled,
    COALESCE(NULLIF((value->'clinic_pro_features'->>'pro_commission_pct'), '')::numeric, 2) AS pro_pct
  FROM public.app_settings
  WHERE key = 'care_payment_config'
  LIMIT 1
)
UPDATE public.care_appointments a
SET platform_commission_amount = ROUND(
      (COALESCE(a.fee_amount, a.consultation_fee, 0) * COALESCE(
        d.commission_pct,
        CASE
          WHEN (SELECT pro_enabled FROM cfg) AND d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
          THEN (SELECT pro_pct FROM cfg)
          ELSE (SELECT global_pct FROM cfg)
        END
      )) / 100.0,
      2
    ),
    doctor_net_amount = GREATEST(
      0,
      ROUND(
        COALESCE(a.fee_amount, a.consultation_fee, 0) - ROUND(
          (COALESCE(a.fee_amount, a.consultation_fee, 0) * COALESCE(
            d.commission_pct,
            CASE
              WHEN (SELECT pro_enabled FROM cfg) AND d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
              THEN (SELECT pro_pct FROM cfg)
              ELSE (SELECT global_pct FROM cfg)
            END
          )) / 100.0,
          2
        ),
        2
      )
    )
FROM public.care_doctors d
WHERE a.doctor_id = d.id
  AND a.payment_status = 'paid'
  AND COALESCE(a.payout_status, 'unpaid') <> 'settled';
