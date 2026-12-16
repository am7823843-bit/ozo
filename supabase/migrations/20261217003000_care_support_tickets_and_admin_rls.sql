-- Care Consultation Support Tickets: schema extensions, Admin is_admin() RLS fix, and secure submission/lookup RPCs

ALTER TABLE public.support_tickets
  ADD COLUMN IF NOT EXISTS care_appointment_id UUID REFERENCES public.care_appointments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS issue_category TEXT,
  ADD COLUMN IF NOT EXISTS patient_name TEXT,
  ADD COLUMN IF NOT EXISTS patient_phone TEXT;

CREATE INDEX IF NOT EXISTS idx_support_tickets_care_appointment_id
  ON public.support_tickets (care_appointment_id)
  WHERE care_appointment_id IS NOT NULL;

DROP POLICY IF EXISTS "Admins can manage all tickets" ON public.support_tickets;
CREATE POLICY "Admins can manage all tickets" ON public.support_tickets
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins/Agents can view and insert messages" ON public.support_ticket_messages;
CREATE POLICY "Admins/Agents can view and insert messages" ON public.support_ticket_messages
  FOR ALL
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE OR REPLACE FUNCTION public.submit_care_support_ticket(
  p_appointment_id UUID,
  p_category TEXT,
  p_subject TEXT,
  p_message TEXT,
  p_patient_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, security
AS $$
DECLARE
  v_apt public.care_appointments%ROWTYPE;
  v_norm_apt_phone TEXT;
  v_norm_input_phone TEXT;
  v_caller_id UUID;
  v_ticket_user_id UUID;
  v_ticket_id UUID;
  v_created_at TIMESTAMPTZ;
BEGIN
  IF p_appointment_id IS NULL OR NULLIF(TRIM(COALESCE(p_message, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Appointment ID and issue details are required';
  END IF;

  SELECT * INTO v_apt
  FROM public.care_appointments
  WHERE id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  v_caller_id := auth.uid();
  v_norm_apt_phone := RIGHT(REGEXP_REPLACE(COALESCE(v_apt.patient_phone, ''), '\D', '', 'g'), 10);
  v_norm_input_phone := RIGHT(REGEXP_REPLACE(COALESCE(p_patient_phone, ''), '\D', '', 'g'), 10);

  IF NOT (
    public.is_admin()
    OR (v_caller_id IS NOT NULL AND v_apt.patient_user_id = v_caller_id)
    OR (v_norm_apt_phone <> '' AND v_norm_input_phone = v_norm_apt_phone)
  ) THEN
    RAISE EXCEPTION 'Not authorized to submit support ticket for this appointment';
  END IF;

  v_ticket_user_id := COALESCE(v_caller_id, v_apt.patient_user_id);

  INSERT INTO public.support_tickets (
    user_id,
    care_appointment_id,
    issue_category,
    patient_name,
    patient_phone,
    subject,
    message,
    status,
    priority
  )
  VALUES (
    v_ticket_user_id,
    v_apt.id,
    NULLIF(TRIM(COALESCE(p_category, '')), ''),
    v_apt.patient_name,
    v_apt.patient_phone,
    COALESCE(NULLIF(TRIM(COALESCE(p_subject, '')), ''), 'Care Consultation Issue'),
    TRIM(p_message),
    'open',
    'high'
  )
  RETURNING id, created_at INTO v_ticket_id, v_created_at;

  INSERT INTO public.support_ticket_messages (
    ticket_id,
    sender_id,
    sender_role,
    message
  )
  VALUES (
    v_ticket_id,
    v_ticket_user_id,
    'user',
    TRIM(p_message)
  );

  RETURN jsonb_build_object(
    'id', v_ticket_id,
    'status', 'open',
    'created_at', v_created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_care_support_ticket(UUID, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_care_support_ticket(UUID, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_care_appointment_tickets(
  p_appointment_id UUID,
  p_patient_phone TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_apt public.care_appointments%ROWTYPE;
  v_norm_apt_phone TEXT;
  v_norm_input_phone TEXT;
  v_caller_id UUID;
  v_result JSONB;
BEGIN
  IF p_appointment_id IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT * INTO v_apt
  FROM public.care_appointments
  WHERE id = p_appointment_id;

  IF NOT FOUND THEN
    RETURN '[]'::jsonb;
  END IF;

  v_caller_id := auth.uid();
  v_norm_apt_phone := RIGHT(REGEXP_REPLACE(COALESCE(v_apt.patient_phone, ''), '\D', '', 'g'), 10);
  v_norm_input_phone := RIGHT(REGEXP_REPLACE(COALESCE(p_patient_phone, ''), '\D', '', 'g'), 10);

  IF NOT (
    public.is_admin()
    OR (v_caller_id IS NOT NULL AND v_apt.patient_user_id = v_caller_id)
    OR (v_norm_apt_phone <> '' AND v_norm_input_phone = v_norm_apt_phone)
  ) THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', t.id,
        'subject', t.subject,
        'issue_category', t.issue_category,
        'message', t.message,
        'status', t.status,
        'priority', t.priority,
        'created_at', t.created_at,
        'messages', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', m.id,
                'sender_role', m.sender_role,
                'message', m.message,
                'created_at', m.created_at
              )
              ORDER BY m.created_at ASC
            )
            FROM public.support_ticket_messages m
            WHERE m.ticket_id = t.id
          ),
          '[]'::jsonb
        )
      )
      ORDER BY t.created_at DESC
    ),
    '[]'::jsonb
  )
  INTO v_result
  FROM public.support_tickets t
  WHERE t.care_appointment_id = p_appointment_id
     OR (
       v_apt.appointment_number IS NOT NULL
       AND v_apt.appointment_number <> ''
       AND t.subject ILIKE '%' || v_apt.appointment_number || '%'
     );

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_care_appointment_tickets(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_care_appointment_tickets(UUID, TEXT) TO anon, authenticated;
