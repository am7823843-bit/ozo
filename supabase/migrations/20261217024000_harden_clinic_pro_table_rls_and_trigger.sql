-- Harden OzoCare Clinic Pro enforcement at PostgreSQL table-trigger & RLS levels:
-- 1. Enforce In-Clinic OPD lock & Monthly Free Quota inside BEFORE INSERT trigger on care_appointments
--    so even direct REST inserts cannot bypass create_care_appointment RPC.
-- 2. Fix care_doctors_public timing_slots key names (video_morning_max_tokens / video_evening_max_tokens).
-- 3. Restrict raw public.care_doctors SELECT to Admin, owning Doctor, or booked Patient (via non-recursive helper)
--    while keeping masked public discovery on public.care_doctors_public.

CREATE OR REPLACE FUNCTION public.enforce_care_appointment_insert()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_doc record;
  v_fee integer;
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
    v_fee := COALESCE(NULLIF(v_doc.teleconsult_fee, 0), v_doc.consultation_fee, 450);
  ELSE
    v_fee := COALESCE(v_doc.consultation_fee, 500);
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

-- Lock trigger function execution away from API callers
REVOKE ALL ON FUNCTION public.enforce_care_appointment_insert() FROM PUBLIC, anon, authenticated;

-- Tighten track_care_doctor_event whitelist & verify doctor exists
CREATE OR REPLACE FUNCTION public.track_care_doctor_event(p_doctor_id uuid, p_event text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_month text;
BEGIN
  IF p_doctor_id IS NULL OR p_event NOT IN ('profile_view', 'call_click', 'whatsapp_click', 'directions_click', 'directions_clicks') THEN
    RETURN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.care_doctors WHERE id = p_doctor_id AND COALESCE(is_verified, false) = true) THEN
    RETURN;
  END IF;
  v_month := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM');

  INSERT INTO public.care_doctor_analytics (
    doctor_id, month_key, profile_views, call_clicks, whatsapp_clicks, directions_clicks, updated_at
  )
  VALUES (
    p_doctor_id,
    v_month,
    CASE WHEN p_event = 'profile_view' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'call_click' THEN 1 ELSE 0 END,
    CASE WHEN p_event = 'whatsapp_click' THEN 1 ELSE 0 END,
    CASE WHEN p_event IN ('directions_click', 'directions_clicks') THEN 1 ELSE 0 END,
    now()
  )
  ON CONFLICT (doctor_id, month_key) DO UPDATE SET
    profile_views = care_doctor_analytics.profile_views + CASE WHEN p_event = 'profile_view' THEN 1 ELSE 0 END,
    call_clicks = care_doctor_analytics.call_clicks + CASE WHEN p_event = 'call_click' THEN 1 ELSE 0 END,
    whatsapp_clicks = care_doctor_analytics.whatsapp_clicks + CASE WHEN p_event = 'whatsapp_click' THEN 1 ELSE 0 END,
    directions_clicks = care_doctor_analytics.directions_clicks + CASE WHEN p_event IN ('directions_click', 'directions_clicks') THEN 1 ELSE 0 END,
    updated_at = now();
END;
$function$;

-- Non-recursive helper so authenticated patients can still read booked doctor details in joins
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
  );
$function$;

REVOKE ALL ON FUNCTION public.has_patient_appointment_with_doctor(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_patient_appointment_with_doctor(uuid) TO authenticated;

-- Recreate masked public view (owner-executed with security_barrier=true) + fix timing_slots field names
DROP VIEW IF EXISTS public.care_doctors_public;

CREATE VIEW public.care_doctors_public
WITH (security_barrier = true) AS
SELECT
  d.id,
  d.user_id,
  d.full_name,
  d.specialty_slug,
  d.qualification,
  d.experience_years,
  d.council_registration_number,
  d.council_state,
  d.hpr_id,
  d.clinic_name,
  CASE
    WHEN (
      (
        d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
        AND COALESCE(d.show_reception_contact, false) = true
        AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_address_map_enabled')::boolean, true) = true
      )
      OR (
        COALESCE((cfg.value->'clinic_pro_features'->>'require_pro_for_in_clinic')::boolean, true) = false
      )
    )
    THEN d.clinic_address
    ELSE NULL
  END AS clinic_address,
  d.city,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE(d.show_reception_contact, false) = true
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_contact_buttons_enabled')::boolean, true) = true
    THEN d.phone
    ELSE NULL
  END AS phone,
  d.consultation_fee,
  d.teleconsult_fee,
  d.avatar_url,
  d.is_verified,
  d.is_online,
  d.available_days,
  CASE
    WHEN (d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now())
      OR COALESCE((cfg.value->'clinic_pro_features'->>'require_pro_for_in_clinic')::boolean, true) = false
    THEN d.timing_slots
    ELSE jsonb_build_object(
      'video_enabled', COALESCE((d.timing_slots->>'video_enabled')::boolean, true),
      'video_same_as_clinic', false,
      'video_morning_enabled', COALESCE((d.timing_slots->>'video_morning_enabled')::boolean, true),
      'video_evening_enabled', COALESCE((d.timing_slots->>'video_evening_enabled')::boolean, true),
      'video_morning', COALESCE(NULLIF(d.timing_slots->>'video_morning', ''), NULLIF(d.timing_slots->>'morning', ''), '10:00 AM - 01:00 PM'),
      'video_evening', COALESCE(NULLIF(d.timing_slots->>'video_evening', ''), NULLIF(d.timing_slots->>'evening', ''), '05:00 PM - 08:30 PM'),
      'video_morning_max_tokens', COALESCE(d.timing_slots->'video_morning_max_tokens', d.timing_slots->'morning_max_tokens', '25'::jsonb),
      'video_evening_max_tokens', COALESCE(d.timing_slots->'video_evening_max_tokens', d.timing_slots->'evening_max_tokens', '25'::jsonb)
    )
  END AS timing_slots,
  d.rating,
  d.total_patients_consulted,
  d.bio,
  d.languages,
  d.signature_url,
  d.blocked_dates,
  d.reception_desk_plan_id,
  d.reception_desk_expires_at,
  d.show_reception_contact,
  d.created_at,
  d.updated_at,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE(d.show_reception_contact, false) = true
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_clinic_notice_enabled')::boolean, true) = true
    THEN d.clinic_notice
    ELSE NULL
  END AS clinic_notice,
  (d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()) AS is_reception_pro,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE(d.show_reception_contact, false) = true
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_address_map_enabled')::boolean, true) = true
    THEN d.clinic_lat
    ELSE NULL
  END AS clinic_lat,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE(d.show_reception_contact, false) = true
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_address_map_enabled')::boolean, true) = true
    THEN d.clinic_lng
    ELSE NULL
  END AS clinic_lng,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE(d.show_reception_contact, false) = true
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_clinic_gallery_enabled')::boolean, true) = true
    THEN COALESCE(d.clinic_photos, '[]'::jsonb)
    ELSE '[]'::jsonb
  END AS clinic_photos,
  CASE
    WHEN d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now()
      AND COALESCE((cfg.value->'clinic_pro_features'->>'pro_rx_branding_enabled')::boolean, true) = true
    THEN d.clinic_logo_url
    ELSE NULL
  END AS clinic_logo_url,
  (
    (d.reception_desk_expires_at IS NOT NULL AND d.reception_desk_expires_at > now())
    OR COALESCE((cfg.value->'clinic_pro_features'->>'require_pro_for_in_clinic')::boolean, true) = false
  ) AS in_clinic_allowed
FROM public.care_doctors d
LEFT JOIN public.app_settings cfg ON cfg.key = 'care_payment_config';

GRANT SELECT ON public.care_doctors_public TO anon, authenticated, service_role;

-- Restrict base care_doctors SELECT so raw unmasked phone/address/email/commission_pct are blocked from public REST scraping
DROP POLICY IF EXISTS "Care doctors readable publicly" ON public.care_doctors;
CREATE POLICY "Care doctors readable by owner, booked patient, or admin"
  ON public.care_doctors FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR user_id = (select auth.uid())
    OR public.has_patient_appointment_with_doctor(id)
  );
