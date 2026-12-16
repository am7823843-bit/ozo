-- Harden Care RPCs, patient-doctor RLS check, payout table roles, and function EXECUTE grants

-- 1. Confirmed appointments only unlock raw care_doctors row access for patients
CREATE OR REPLACE FUNCTION public.has_patient_appointment_with_doctor(p_doctor_id uuid)
 RETURNS boolean
 LANGUAGE sql
 SECURITY DEFINER
 STABLE
 SET search_path TO 'public'
AS $function$
  SELECT auth.uid() IS NOT NULL AND EXISTS (
    SELECT 1
    FROM public.care_appointments a
    WHERE a.doctor_id = p_doctor_id
      AND a.patient_user_id = auth.uid()
      AND COALESCE(a.status, 'booked') <> 'cancelled'
      AND (
        COALESCE(a.payment_status, '') = 'paid'
        OR COALESCE(a.payment_method, '') = 'pay_at_clinic'
      )
  );
$function$;

REVOKE ALL ON FUNCTION public.has_patient_appointment_with_doctor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_patient_appointment_with_doctor(uuid) TO authenticated;

-- 2. Sanitize care_doctors JSON inside booking, room, and history RPCs
CREATE OR REPLACE FUNCTION public.create_care_appointment(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_apt public.care_appointments;
  v_doc record;
  v_doc_json jsonb;
  v_features jsonb;
  v_has_pro boolean;
  v_mode text;
  v_month_count integer;
  v_monthly_limit integer;
  v_apt_num text;
  v_room_id text;
BEGIN
  SELECT * INTO v_doc
  FROM public.care_doctors
  WHERE id = (p_payload->>'doctor_id')::uuid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  SELECT COALESCE(value->'clinic_pro_features', '{}'::jsonb) INTO v_features
  FROM public.app_settings
  WHERE key = 'care_payment_config';

  v_has_pro := (v_doc.reception_desk_expires_at IS NOT NULL AND v_doc.reception_desk_expires_at > now());
  v_mode := COALESCE(NULLIF(p_payload->>'consultation_type', ''), NULLIF(p_payload->>'consultation_mode', ''), 'clinic_visit');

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

  v_apt_num := COALESCE(
    NULLIF(p_payload->>'appointment_number', ''),
    'CARE-' || right((extract(epoch from now()) * 1000)::bigint::text, 6) || '-' || (10 + floor(random() * 89)::int)::text
  );
  v_room_id := COALESCE(NULLIF(p_payload->>'meeting_room_id', ''), 'care-room-' || lower(v_apt_num));

  INSERT INTO public.care_appointments (
    doctor_id,
    patient_user_id,
    patient_name,
    patient_phone,
    patient_age,
    patient_gender,
    consultation_type,
    consultation_mode,
    appointment_date,
    time_slot,
    slot_time,
    symptoms,
    symptoms_description,
    attachments,
    consultation_fee,
    fee_amount,
    payment_method,
    appointment_number,
    meeting_room_id,
    call_status,
    status
  )
  VALUES (
    v_doc.id,
    COALESCE(auth.uid(), NULLIF(p_payload->>'patient_user_id', '')::uuid),
    p_payload->>'patient_name',
    p_payload->>'patient_phone',
    NULLIF(p_payload->>'patient_age', '')::integer,
    p_payload->>'patient_gender',
    v_mode,
    v_mode,
    (p_payload->>'appointment_date')::date,
    COALESCE(NULLIF(p_payload->>'time_slot', ''), NULLIF(p_payload->>'slot_time', '')),
    COALESCE(NULLIF(p_payload->>'slot_time', ''), NULLIF(p_payload->>'time_slot', '')),
    COALESCE(NULLIF(p_payload->>'symptoms', ''), NULLIF(p_payload->>'symptoms_description', ''), 'General Health Consultation'),
    COALESCE(NULLIF(p_payload->>'symptoms_description', ''), NULLIF(p_payload->>'symptoms', ''), 'General Health Consultation'),
    COALESCE(p_payload->'attachments', '[]'::jsonb),
    COALESCE(NULLIF(p_payload->>'consultation_fee', '')::integer, NULLIF(p_payload->>'fee_amount', '')::integer, 500),
    COALESCE(NULLIF(p_payload->>'fee_amount', '')::integer, NULLIF(p_payload->>'consultation_fee', '')::integer, 500),
    COALESCE(NULLIF(p_payload->>'payment_method', ''), 'pay_at_clinic'),
    v_apt_num,
    v_room_id,
    'pending',
    'booked'
  )
  RETURNING * INTO v_apt;

  IF COALESCE(v_apt.payment_status, '') = 'paid' OR COALESCE(v_apt.payment_method, '') = 'pay_at_clinic' THEN
    SELECT (to_jsonb(d) - 'commission_pct' - 'council_certificate_url' - 'verification_notes' - 'email')
    INTO v_doc_json
    FROM public.care_doctors d
    WHERE d.id = v_apt.doctor_id;
  ELSE
    SELECT to_jsonb(dp)
    INTO v_doc_json
    FROM public.care_doctors_public dp
    WHERE dp.id = v_apt.doctor_id;
  END IF;

  RETURN to_jsonb(v_apt) || jsonb_build_object('care_doctors', v_doc_json);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_care_consultation_room(p_lookup text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_apt public.care_appointments;
  v_doc jsonb;
  v_rx jsonb;
BEGIN
  IF NULLIF(trim(COALESCE(p_lookup, '')), '') IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_apt
  FROM public.care_appointments a
  WHERE a.id::text = trim(p_lookup) OR a.appointment_number = trim(p_lookup)
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF COALESCE(v_apt.status, 'booked') <> 'cancelled'
     AND (COALESCE(v_apt.payment_status, '') = 'paid' OR COALESCE(v_apt.payment_method, '') = 'pay_at_clinic') THEN
    SELECT (to_jsonb(d) - 'commission_pct' - 'council_certificate_url' - 'verification_notes' - 'email')
    INTO v_doc
    FROM public.care_doctors d
    WHERE d.id = v_apt.doctor_id;
  ELSE
    SELECT to_jsonb(dp)
    INTO v_doc
    FROM public.care_doctors_public dp
    WHERE dp.id = v_apt.doctor_id;
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(rx) ORDER BY rx.created_at DESC), '[]'::jsonb)
  INTO v_rx
  FROM public.care_prescriptions rx
  WHERE rx.appointment_id = v_apt.id;

  RETURN to_jsonb(v_apt) || jsonb_build_object('care_doctors', v_doc, 'care_prescriptions', v_rx);
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_care_appointments_by_phone(p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_clean text := right(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), 10);
  v_result jsonb := '[]'::jsonb;
BEGIN
  IF length(v_clean) < 10 AND auth.uid() IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(jsonb_agg(row_obj ORDER BY (row_obj->>'appointment_date') DESC, (row_obj->>'created_at') DESC), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT
      to_jsonb(a) ||
      jsonb_build_object(
        'care_doctors',
        CASE
          WHEN COALESCE(a.status, 'booked') <> 'cancelled'
               AND (COALESCE(a.payment_status, '') = 'paid' OR COALESCE(a.payment_method, '') = 'pay_at_clinic')
          THEN (
            SELECT (to_jsonb(d) - 'commission_pct' - 'council_certificate_url' - 'verification_notes' - 'email')
            FROM public.care_doctors d
            WHERE d.id = a.doctor_id
          )
          ELSE (
            SELECT to_jsonb(dp)
            FROM public.care_doctors_public dp
            WHERE dp.id = a.doctor_id
          )
        END,
        'care_prescriptions', COALESCE(
          (SELECT jsonb_agg(to_jsonb(rx) ORDER BY rx.created_at DESC) FROM public.care_prescriptions rx WHERE rx.appointment_id = a.id),
          '[]'::jsonb
        )
      ) AS row_obj
    FROM public.care_appointments a
    WHERE
      (length(v_clean) = 10 AND right(regexp_replace(COALESCE(a.patient_phone, ''), '\D', '', 'g'), 10) = v_clean)
      OR (NULLIF(trim(COALESCE(p_phone, '')), '') IS NOT NULL AND a.patient_phone = trim(p_phone))
      OR (auth.uid() IS NOT NULL AND a.patient_user_id = auth.uid())
    LIMIT 100
  ) sub;

  RETURN v_result;
END;
$function$;

-- 3. Restrict payout RLS policies to authenticated role cleanly
DROP POLICY IF EXISTS "Doctors and admins can insert payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can insert payout accounts"
  ON public.care_doctor_payout_accounts FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id AND d.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Doctors and admins can update payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can update payout accounts"
  ON public.care_doctor_payout_accounts FOR UPDATE
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id AND d.user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id AND d.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Doctors and admins can view payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can view payout accounts"
  ON public.care_doctor_payout_accounts FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id AND d.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Admins can update payout requests" ON public.care_doctor_payout_requests;
CREATE POLICY "Admins can update payout requests"
  ON public.care_doctor_payout_requests FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Doctors and admins can view payout requests" ON public.care_doctor_payout_requests;
CREATE POLICY "Doctors and admins can view payout requests"
  ON public.care_doctor_payout_requests FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_requests.doctor_id AND d.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Doctors and admins can view care payouts" ON public.care_doctor_payouts;
CREATE POLICY "Doctors and admins can view care payouts"
  ON public.care_doctor_payouts FOR SELECT
  TO authenticated
  USING (
    public.is_admin() OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payouts.doctor_id AND d.user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "Only admins can insert care payouts" ON public.care_doctor_payouts;
CREATE POLICY "Only admins can insert care payouts"
  ON public.care_doctor_payouts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_admin());

-- 4. Revoke unneeded public/anon EXECUTE privileges on trigger and admin/doctor RPCs
REVOKE ALL ON FUNCTION public.check_care_doctor_blocked_date() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_care_appointment_payments() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_care_doctor_admin_fields() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.protect_care_doctor_payout_verification() FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.adjust_care_appointment_commission(uuid, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.clear_care_appointment_recording(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.reject_doctor_payout_request(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.request_doctor_payout(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_care_appointment_recording(uuid, text, text, text, integer, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.settle_doctor_payout(uuid, uuid[], text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sync_unpaid_care_commissions() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_doctor_commission_rate(uuid, numeric, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_doctor_payout_account(uuid, boolean) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.adjust_care_appointment_commission(uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.clear_care_appointment_recording(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reject_doctor_payout_request(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.request_doctor_payout(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_care_appointment_recording(uuid, text, text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.settle_doctor_payout(uuid, uuid[], text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sync_unpaid_care_commissions() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_doctor_commission_rate(uuid, numeric, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_doctor_payout_account(uuid, boolean) TO authenticated;
