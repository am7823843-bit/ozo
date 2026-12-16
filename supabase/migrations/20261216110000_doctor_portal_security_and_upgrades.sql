-- ============================================================================
-- OzoCare Doctor Portal Security Hardening & Clinical Upgrades
-- 1. Add missing clinical/profile/prescription columns
-- 2. Add performance indexes on care_* tables
-- 3. Harden protect_care_doctor_admin_fields() trigger
-- 4. Replace permissive "Public All *" RLS policies with least-privilege policies
-- 5. Add SECURITY DEFINER RPCs for safe patient lookups, booking, Rx issuance, notes & telemetry
-- ============================================================================

-- 1. Schema extensions
ALTER TABLE public.care_doctors
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS languages text[] DEFAULT ARRAY['Hindi', 'English'],
  ADD COLUMN IF NOT EXISTS signature_url text,
  ADD COLUMN IF NOT EXISTS blocked_dates jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rx_templates jsonb DEFAULT '[]'::jsonb;

ALTER TABLE public.care_appointments
  ADD COLUMN IF NOT EXISTS doctor_notes text;

ALTER TABLE public.care_prescriptions
  ADD COLUMN IF NOT EXISTS vitals jsonb,
  ADD COLUMN IF NOT EXISTS investigations text[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS updated_at timestamptz;

-- 2. Query performance indexes
CREATE INDEX IF NOT EXISTS idx_care_doctors_user_id ON public.care_doctors (user_id);
CREATE INDEX IF NOT EXISTS idx_care_doctors_verified_rating ON public.care_doctors (is_verified, rating DESC);
CREATE INDEX IF NOT EXISTS idx_care_appointments_doctor_date ON public.care_appointments (doctor_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_care_appointments_patient_phone ON public.care_appointments (patient_phone);
CREATE INDEX IF NOT EXISTS idx_care_appointments_patient_user ON public.care_appointments (patient_user_id);
CREATE INDEX IF NOT EXISTS idx_care_prescriptions_doctor_created ON public.care_prescriptions (doctor_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_care_prescriptions_appointment ON public.care_prescriptions (appointment_id);

-- 3. Harden doctor admin fields trigger
CREATE OR REPLACE FUNCTION public.protect_care_doctor_admin_fields()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_is_privileged boolean;
BEGIN
  v_is_privileged := (auth.role() = 'service_role') OR public.is_admin();

  IF NOT v_is_privileged THEN
    IF TG_OP = 'INSERT' THEN
      NEW.commission_pct := NULL;
      NEW.is_verified := false;
      NEW.verified_at := NULL;
      NEW.verification_notes := NULL;
      NEW.rating := 5.0;
      NEW.total_patients_consulted := 0;
      IF auth.uid() IS NOT NULL THEN
        NEW.user_id := auth.uid();
      END IF;
    ELSIF TG_OP = 'UPDATE' THEN
      NEW.commission_pct := OLD.commission_pct;
      NEW.is_verified := OLD.is_verified;
      NEW.verified_at := OLD.verified_at;
      NEW.verification_notes := OLD.verification_notes;
      NEW.rating := OLD.rating;
      NEW.total_patients_consulted := OLD.total_patients_consulted;
      NEW.user_id := OLD.user_id;
      IF COALESCE(OLD.is_verified, false) = true THEN
        NEW.council_registration_number := OLD.council_registration_number;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

-- 4. Reject bookings on doctor leave/blocked dates
CREATE OR REPLACE FUNCTION public.check_care_doctor_blocked_date()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_blocked jsonb;
  v_date_text text;
BEGIN
  IF NEW.appointment_date IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT blocked_dates INTO v_blocked
  FROM public.care_doctors
  WHERE id = NEW.doctor_id;

  v_date_text := NEW.appointment_date::text;
  IF v_blocked IS NOT NULL AND jsonb_typeof(v_blocked) = 'array' THEN
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_blocked) AS d(val)
      WHERE d.val = v_date_text
    ) THEN
      RAISE EXCEPTION 'Doctor is on leave / unavailable on %. Please select another date.', v_date_text;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS trg_check_care_doctor_blocked_date ON public.care_appointments;
CREATE TRIGGER trg_check_care_doctor_blocked_date
  BEFORE INSERT ON public.care_appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.check_care_doctor_blocked_date();

-- 5. Least-privilege RLS Policies
ALTER TABLE public.care_doctors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.care_prescriptions ENABLE ROW LEVEL SECURITY;

-- care_doctors
DROP POLICY IF EXISTS "Public All Care Doctors" ON public.care_doctors;
DROP POLICY IF EXISTS "Public Read Care Doctors" ON public.care_doctors;
DROP POLICY IF EXISTS "Care doctors readable publicly" ON public.care_doctors;
DROP POLICY IF EXISTS "Doctors or admins can insert own profile" ON public.care_doctors;
DROP POLICY IF EXISTS "Doctors or admins can update own profile" ON public.care_doctors;
DROP POLICY IF EXISTS "Only admins can delete doctors" ON public.care_doctors;

CREATE POLICY "Care doctors readable publicly"
  ON public.care_doctors FOR SELECT
  USING (true);

CREATE POLICY "Doctors or admins can insert own profile"
  ON public.care_doctors FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  );

CREATE POLICY "Doctors or admins can update own profile"
  ON public.care_doctors FOR UPDATE
  USING (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  )
  WITH CHECK (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND user_id = auth.uid())
  );

CREATE POLICY "Only admins can delete doctors"
  ON public.care_doctors FOR DELETE
  USING (public.is_admin());

-- care_appointments
DROP POLICY IF EXISTS "Public All Care Appointments" ON public.care_appointments;
DROP POLICY IF EXISTS "Appointments readable by participant doctor or admin" ON public.care_appointments;
DROP POLICY IF EXISTS "Patients can book appointments" ON public.care_appointments;
DROP POLICY IF EXISTS "Appointments updatable by participant doctor or admin" ON public.care_appointments;
DROP POLICY IF EXISTS "Only admins can delete appointments" ON public.care_appointments;

CREATE POLICY "Appointments readable by participant doctor or admin"
  ON public.care_appointments FOR SELECT
  USING (
    public.is_admin()
    OR (
      auth.uid() IS NOT NULL AND (
        patient_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.care_doctors d
          WHERE d.id = care_appointments.doctor_id AND d.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Patients can book appointments"
  ON public.care_appointments FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Appointments updatable by participant doctor or admin"
  ON public.care_appointments FOR UPDATE
  USING (
    public.is_admin()
    OR (
      auth.uid() IS NOT NULL AND (
        patient_user_id = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.care_doctors d
          WHERE d.id = care_appointments.doctor_id AND d.user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Only admins can delete appointments"
  ON public.care_appointments FOR DELETE
  USING (public.is_admin());

-- care_prescriptions
DROP POLICY IF EXISTS "Public All Care Prescriptions" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Prescriptions readable by participant doctor or admin" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Doctors or admins can create prescriptions" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Issuing doctor or admin can update prescriptions" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Only admins can delete prescriptions" ON public.care_prescriptions;

CREATE POLICY "Prescriptions readable by participant doctor or admin"
  ON public.care_prescriptions FOR SELECT
  USING (
    public.is_admin()
    OR (
      auth.uid() IS NOT NULL AND (
        EXISTS (
          SELECT 1 FROM public.care_doctors d
          WHERE d.id = care_prescriptions.doctor_id AND d.user_id = auth.uid()
        )
        OR EXISTS (
          SELECT 1 FROM public.care_appointments a
          WHERE a.id = care_prescriptions.appointment_id AND a.patient_user_id = auth.uid()
        )
      )
    )
  );

CREATE POLICY "Doctors or admins can create prescriptions"
  ON public.care_prescriptions FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR (
      auth.uid() IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.care_doctors d
        WHERE d.id = care_prescriptions.doctor_id AND d.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Issuing doctor or admin can update prescriptions"
  ON public.care_prescriptions FOR UPDATE
  USING (
    public.is_admin()
    OR (
      auth.uid() IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.care_doctors d
        WHERE d.id = care_prescriptions.doctor_id AND d.user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Only admins can delete prescriptions"
  ON public.care_prescriptions FOR DELETE
  USING (public.is_admin());

-- 6. SECURITY DEFINER RPCs for Safe Patient & Doctor Flows

-- 6a. Secure doctor linking when created by Admin without user_id
CREATE OR REPLACE FUNCTION public.claim_my_doctor_profile()
 RETURNS public.care_doctors
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_user record;
  v_doc public.care_doctors;
  v_phone_last10 text;
BEGIN
  IF v_uid IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_doc
  FROM public.care_doctors
  WHERE user_id = v_uid
  LIMIT 1;

  IF FOUND THEN
    RETURN v_doc;
  END IF;

  SELECT phone, email INTO v_user
  FROM auth.users
  WHERE id = v_uid;

  v_phone_last10 := right(regexp_replace(COALESCE(v_user.phone, ''), '\D', '', 'g'), 10);

  SELECT * INTO v_doc
  FROM public.care_doctors
  WHERE user_id IS NULL
    AND (
      (v_phone_last10 <> '' AND right(regexp_replace(COALESCE(phone, ''), '\D', '', 'g'), 10) = v_phone_last10)
      OR (NULLIF(trim(COALESCE(v_user.email, '')), '') IS NOT NULL AND lower(trim(email)) = lower(trim(v_user.email)))
    )
  LIMIT 1;

  IF FOUND THEN
    UPDATE public.care_doctors
    SET user_id = v_uid, updated_at = now()
    WHERE id = v_doc.id
    RETURNING * INTO v_doc;
    RETURN v_doc;
  END IF;

  RETURN NULL;
END;
$function$;

-- 6b. Aggregated slot/session count RPC (zero PII)
CREATE OR REPLACE FUNCTION public.get_care_session_queue_stats(
  p_doctor_id uuid,
  p_date date
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_morning_booked integer := 0;
  v_evening_booked integer := 0;
  v_max_token integer := 0;
  v_booked_slots jsonb := '[]'::jsonb;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE NOT (COALESCE(time_slot, slot_time, '') ~* 'evening')),
    COUNT(*) FILTER (WHERE COALESCE(time_slot, slot_time, '') ~* 'evening'),
    COALESCE(MAX(token_number), 0),
    COALESCE(jsonb_agg(COALESCE(time_slot, slot_time)) FILTER (WHERE COALESCE(time_slot, slot_time, '') <> ''), '[]'::jsonb)
  INTO v_morning_booked, v_evening_booked, v_max_token, v_booked_slots
  FROM public.care_appointments
  WHERE doctor_id = p_doctor_id
    AND appointment_date = p_date
    AND status IN ('booked', 'in_consultation', 'completed')
    AND NOT (COALESCE(payment_status, '') = 'pending' AND created_at < now() - interval '15 minutes');

  RETURN jsonb_build_object(
    'morningBooked', COALESCE(v_morning_booked, 0),
    'eveningBooked', COALESCE(v_evening_booked, 0),
    'nextTokenNumber', COALESCE(v_max_token, 0) + 1,
    'bookedSlots', COALESCE(v_booked_slots, '[]'::jsonb)
  );
END;
$function$;

-- 6c. Safe guest/patient appointment booking returning nested doctor JSON
CREATE OR REPLACE FUNCTION public.create_care_appointment(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_apt public.care_appointments;
  v_doc jsonb;
  v_apt_num text;
  v_room_id text;
BEGIN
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
    (p_payload->>'doctor_id')::uuid,
    COALESCE(auth.uid(), NULLIF(p_payload->>'patient_user_id', '')::uuid),
    p_payload->>'patient_name',
    p_payload->>'patient_phone',
    NULLIF(p_payload->>'patient_age', '')::integer,
    p_payload->>'patient_gender',
    COALESCE(NULLIF(p_payload->>'consultation_type', ''), NULLIF(p_payload->>'consultation_mode', ''), 'clinic_visit'),
    COALESCE(NULLIF(p_payload->>'consultation_mode', ''), NULLIF(p_payload->>'consultation_type', ''), 'clinic_visit'),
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

  SELECT to_jsonb(d) INTO v_doc
  FROM public.care_doctors d
  WHERE d.id = v_apt.doctor_id;

  RETURN to_jsonb(v_apt) || jsonb_build_object('care_doctors', v_doc);
END;
$function$;

-- 6d. Patient appointments lookup by phone (or logged-in auth.uid)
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
        'care_doctors', (SELECT to_jsonb(d) FROM public.care_doctors d WHERE d.id = a.doctor_id),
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

-- 6e. Patient prescriptions lookup by phone / user_id
CREATE OR REPLACE FUNCTION public.get_care_prescriptions_by_phone(p_phone text)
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

  SELECT COALESCE(jsonb_agg(row_obj ORDER BY (row_obj->>'created_at') DESC), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT
      to_jsonb(rx) ||
      jsonb_build_object(
        'care_doctors', (SELECT to_jsonb(d) FROM public.care_doctors d WHERE d.id = rx.doctor_id),
        'care_appointments', to_jsonb(a)
      ) AS row_obj
    FROM public.care_prescriptions rx
    JOIN public.care_appointments a ON a.id = rx.appointment_id
    WHERE
      (length(v_clean) = 10 AND right(regexp_replace(COALESCE(a.patient_phone, ''), '\D', '', 'g'), 10) = v_clean)
      OR (NULLIF(trim(COALESCE(p_phone, '')), '') IS NOT NULL AND a.patient_phone = trim(p_phone))
      OR (auth.uid() IS NOT NULL AND a.patient_user_id = auth.uid())
    LIMIT 100
  ) sub;

  RETURN v_result;
END;
$function$;

-- 6f. Patient room lookup by exact UUID or exact appointment_number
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

  SELECT to_jsonb(d) INTO v_doc FROM public.care_doctors d WHERE d.id = v_apt.doctor_id;
  SELECT COALESCE(jsonb_agg(to_jsonb(rx) ORDER BY rx.created_at DESC), '[]'::jsonb)
  INTO v_rx
  FROM public.care_prescriptions rx
  WHERE rx.appointment_id = v_apt.id;

  RETURN to_jsonb(v_apt) || jsonb_build_object('care_doctors', v_doc, 'care_prescriptions', v_rx);
END;
$function$;

-- 6g. Cancel appointment safely for logged-in user, phone holder, doctor or admin
CREATE OR REPLACE FUNCTION public.cancel_care_appointment(
  p_appointment_id uuid,
  p_phone text DEFAULT NULL
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_apt record;
  v_clean_input text := right(regexp_replace(COALESCE(p_phone, ''), '\D', '', 'g'), 10);
  v_clean_apt text;
  v_doc_uid uuid;
BEGIN
  SELECT a.*, d.user_id AS doc_user_id
  INTO v_apt
  FROM public.care_appointments a
  JOIN public.care_doctors d ON d.id = a.doctor_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  v_clean_apt := right(regexp_replace(COALESCE(v_apt.patient_phone, ''), '\D', '', 'g'), 10);

  IF NOT (
    public.is_admin()
    OR (auth.uid() IS NOT NULL AND v_apt.patient_user_id = auth.uid())
    OR (auth.uid() IS NOT NULL AND v_apt.doc_user_id = auth.uid())
    OR (length(v_clean_input) = 10 AND v_clean_input = v_clean_apt)
  ) THEN
    RAISE EXCEPTION 'Unauthorized cancellation request';
  END IF;

  UPDATE public.care_appointments
  SET status = 'cancelled'
  WHERE id = p_appointment_id
    AND status <> 'completed';

  RETURN TRUE;
END;
$function$;

-- 6h. Atomic prescription creation/amendment RPC
CREATE OR REPLACE FUNCTION public.issue_care_prescription(
  p_appointment_id uuid,
  p_diagnosis text,
  p_medicines jsonb,
  p_general_advice text DEFAULT NULL,
  p_follow_up_date date DEFAULT NULL,
  p_vitals jsonb DEFAULT NULL,
  p_investigations text[] DEFAULT '{}'::text[],
  p_prescription_id uuid DEFAULT NULL
)
 RETURNS public.care_prescriptions
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_apt record;
  v_doc record;
  v_rx public.care_prescriptions;
  v_was_completed boolean;
BEGIN
  SELECT * INTO v_apt
  FROM public.care_appointments
  WHERE id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  SELECT * INTO v_doc
  FROM public.care_doctors
  WHERE id = v_apt.doctor_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Doctor not found';
  END IF;

  IF NOT public.is_admin() AND (auth.uid() IS NULL OR v_doc.user_id IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized: Only the assigned doctor can issue prescriptions';
  END IF;

  v_was_completed := (v_apt.status = 'completed');

  IF p_prescription_id IS NOT NULL THEN
    UPDATE public.care_prescriptions
    SET
      diagnosis = COALESCE(NULLIF(trim(p_diagnosis), ''), diagnosis),
      medicines = COALESCE(p_medicines, medicines),
      general_advice = p_general_advice,
      follow_up_date = p_follow_up_date,
      vitals = COALESCE(p_vitals, vitals),
      investigations = COALESCE(p_investigations, investigations),
      doctor_signature_url = COALESCE(v_doc.signature_url, doctor_signature_url),
      updated_at = now()
    WHERE id = p_prescription_id AND doctor_id = v_doc.id
    RETURNING * INTO v_rx;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Prescription not found for amendment';
    END IF;
  ELSE
    INSERT INTO public.care_prescriptions (
      appointment_id,
      doctor_id,
      patient_name,
      diagnosis,
      medicines,
      general_advice,
      follow_up_date,
      vitals,
      investigations,
      doctor_signature_url,
      created_at
    )
    VALUES (
      v_apt.id,
      v_doc.id,
      v_apt.patient_name,
      COALESCE(NULLIF(trim(p_diagnosis), ''), 'General Clinical Observation'),
      COALESCE(p_medicines, '[]'::jsonb),
      COALESCE(p_general_advice, 'Plenty of fluids & rest'),
      p_follow_up_date,
      p_vitals,
      COALESCE(p_investigations, '{}'::text[]),
      v_doc.signature_url,
      now()
    )
    RETURNING * INTO v_rx;

    UPDATE public.care_appointments
    SET
      prescription_id = v_rx.id,
      status = 'completed'
    WHERE id = v_apt.id;

    IF NOT v_was_completed THEN
      UPDATE public.care_doctors
      SET total_patients_consulted = COALESCE(total_patients_consulted, 0) + 1
      WHERE id = v_doc.id;
    END IF;
  END IF;

  RETURN v_rx;
END;
$function$;

-- 6i. Save Doctor Private Clinical Notes & Call Telemetry
CREATE OR REPLACE FUNCTION public.save_care_appointment_clinical_notes(
  p_appointment_id uuid,
  p_notes text
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_doc_uid uuid;
BEGIN
  SELECT d.user_id INTO v_doc_uid
  FROM public.care_appointments a
  JOIN public.care_doctors d ON d.id = a.doctor_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF NOT public.is_admin() AND (auth.uid() IS NULL OR v_doc_uid IS DISTINCT FROM auth.uid()) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.care_appointments
  SET doctor_notes = p_notes
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_care_call_telemetry(
  p_appointment_id uuid,
  p_call_status text,
  p_duration_sec integer DEFAULT NULL
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_doc_uid uuid;
BEGIN
  SELECT d.user_id INTO v_doc_uid
  FROM public.care_appointments a
  JOIN public.care_doctors d ON d.id = a.doctor_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RETURN FALSE;
  END IF;

  IF NOT public.is_admin() AND (auth.uid() IS NULL OR v_doc_uid IS DISTINCT FROM auth.uid()) THEN
    RETURN FALSE;
  END IF;

  UPDATE public.care_appointments
  SET
    call_status = COALESCE(NULLIF(p_call_status, ''), call_status),
    call_started_at = CASE
      WHEN p_call_status IN ('connecting', 'connected') AND call_started_at IS NULL THEN now()
      ELSE call_started_at
    END,
    call_ended_at = CASE
      WHEN p_call_status IN ('ended', 'completed') THEN now()
      ELSE call_ended_at
    END,
    call_duration_seconds = CASE
      WHEN p_duration_sec IS NOT NULL AND p_duration_sec >= 0 THEN p_duration_sec
      ELSE call_duration_seconds
    END
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$function$;
