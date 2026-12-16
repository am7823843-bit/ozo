-- Support separate Clinic Visit and Video Teleconsult session schedules & queue tracking

CREATE OR REPLACE FUNCTION public.get_care_session_queue_stats(p_doctor_id uuid, p_date date)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_morning_booked integer := 0;
  v_evening_booked integer := 0;
  v_video_morning_booked integer := 0;
  v_video_evening_booked integer := 0;
  v_max_token integer := 0;
  v_booked_slots jsonb := '[]'::jsonb;
BEGIN
  SELECT
    COUNT(*) FILTER (
      WHERE COALESCE(consultation_type, consultation_mode, 'clinic_visit') <> 'teleconsult'
        AND NOT (COALESCE(time_slot, slot_time, '') ~* 'evening|night')
    ),
    COUNT(*) FILTER (
      WHERE COALESCE(consultation_type, consultation_mode, 'clinic_visit') <> 'teleconsult'
        AND (COALESCE(time_slot, slot_time, '') ~* 'evening|night')
    ),
    COUNT(*) FILTER (
      WHERE COALESCE(consultation_type, consultation_mode, 'clinic_visit') = 'teleconsult'
        AND NOT (COALESCE(time_slot, slot_time, '') ~* 'evening|night')
    ),
    COUNT(*) FILTER (
      WHERE COALESCE(consultation_type, consultation_mode, 'clinic_visit') = 'teleconsult'
        AND (COALESCE(time_slot, slot_time, '') ~* 'evening|night')
    ),
    COALESCE(MAX(token_number), 0),
    COALESCE(jsonb_agg(COALESCE(time_slot, slot_time)) FILTER (WHERE COALESCE(time_slot, slot_time, '') <> ''), '[]'::jsonb)
  INTO v_morning_booked, v_evening_booked, v_video_morning_booked, v_video_evening_booked, v_max_token, v_booked_slots
  FROM public.care_appointments
  WHERE doctor_id = p_doctor_id
    AND appointment_date = p_date
    AND status IN ('booked', 'in_consultation', 'completed')
    AND NOT (COALESCE(payment_status, '') = 'pending' AND created_at < now() - interval '15 minutes');

  RETURN jsonb_build_object(
    'morningBooked', COALESCE(v_morning_booked, 0),
    'eveningBooked', COALESCE(v_evening_booked, 0),
    'videoMorningBooked', COALESCE(v_video_morning_booked, 0),
    'videoEveningBooked', COALESCE(v_video_evening_booked, 0),
    'nextTokenNumber', COALESCE(v_max_token, 0) + 1,
    'bookedSlots', COALESCE(v_booked_slots, '[]'::jsonb)
  );
END;
$function$;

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
  v_slot_text text;
  v_is_session_booking boolean := false;
  v_is_evening boolean := false;
  v_video_same_as_clinic boolean := true;
  v_max_tokens integer := 0;
  v_session_count integer := 0;
  v_next_token integer := 1;
BEGIN
  SELECT id, consultation_fee, teleconsult_fee, timing_slots
  INTO v_doc
  FROM public.care_doctors
  WHERE id = NEW.doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(NEW.doctor_id::text || ':' || COALESCE(NEW.appointment_date::text, '')));

  v_mode := COALESCE(NEW.consultation_type, NEW.consultation_mode, 'clinic_visit');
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
