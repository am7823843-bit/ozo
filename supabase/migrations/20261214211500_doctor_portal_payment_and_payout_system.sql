-- Doctor Portal & OzoCare End-to-End Payment & Payout System

-- 1. Optional per-doctor commission override
ALTER TABLE public.care_doctors
  ADD COLUMN IF NOT EXISTS commission_pct numeric(5,2);

-- 2. Private Doctor Payout Accounts (strict RLS: NEVER exposed publicly)
CREATE TABLE IF NOT EXISTS public.care_doctor_payout_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL UNIQUE REFERENCES public.care_doctors(id) ON DELETE CASCADE,
  user_id uuid,
  preferred_method text NOT NULL DEFAULT 'upi' CHECK (preferred_method IN ('upi', 'bank_transfer')),
  account_holder_name text,
  upi_id text,
  bank_name text,
  account_number text,
  ifsc_code text,
  is_verified boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

ALTER TABLE public.care_doctor_payout_accounts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors and admins can view payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can view payout accounts"
  ON public.care_doctor_payout_accounts
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id
        AND d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Doctors and admins can insert payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can insert payout accounts"
  ON public.care_doctor_payout_accounts
  FOR INSERT
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id
        AND d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Doctors and admins can update payout accounts" ON public.care_doctor_payout_accounts;
CREATE POLICY "Doctors and admins can update payout accounts"
  ON public.care_doctor_payout_accounts
  FOR UPDATE
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id
        AND d.user_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payout_accounts.doctor_id
        AND d.user_id = auth.uid()
    )
  );

-- 3. Payment & Payout columns on care_appointments
ALTER TABLE public.care_appointments
  ADD COLUMN IF NOT EXISTS patient_user_id uuid,
  ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'pay_at_clinic',
  ADD COLUMN IF NOT EXISTS payment_gateway text,
  ADD COLUMN IF NOT EXISTS payment_order_id text,
  ADD COLUMN IF NOT EXISTS payment_id text,
  ADD COLUMN IF NOT EXISTS platform_commission_amount integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS doctor_net_amount integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payout_status text DEFAULT 'not_applicable',
  ADD COLUMN IF NOT EXISTS payout_reference text,
  ADD COLUMN IF NOT EXISTS payout_settled_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_care_appointments_doctor_payout
  ON public.care_appointments (doctor_id, payment_status, payout_status);

CREATE INDEX IF NOT EXISTS idx_care_appointments_payment_order
  ON public.care_appointments (payment_order_id);

-- 4. Immutable Doctor Payout Settlement Ledger
CREATE TABLE IF NOT EXISTS public.care_doctor_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES public.care_doctors(id) ON DELETE RESTRICT,
  appointment_ids uuid[] NOT NULL,
  gross_amount integer NOT NULL CHECK (gross_amount >= 0),
  commission_amount integer NOT NULL CHECK (commission_amount >= 0),
  net_payout_amount integer NOT NULL CHECK (net_payout_amount >= 0),
  payout_method text NOT NULL CHECK (payout_method IN ('upi', 'bank_transfer')),
  payout_destination text,
  utr_reference text NOT NULL,
  notes text,
  settled_by uuid,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_care_doctor_payouts_doctor
  ON public.care_doctor_payouts (doctor_id, created_at DESC);

ALTER TABLE public.care_doctor_payouts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Doctors and admins can view care payouts" ON public.care_doctor_payouts;
CREATE POLICY "Doctors and admins can view care payouts"
  ON public.care_doctor_payouts
  FOR SELECT
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_doctor_payouts.doctor_id
        AND d.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Only admins can insert care payouts" ON public.care_doctor_payouts;
CREATE POLICY "Only admins can insert care payouts"
  ON public.care_doctor_payouts
  FOR INSERT
  WITH CHECK (public.is_admin());

-- 5. Server-side Integrity Triggers for care_appointments
CREATE OR REPLACE FUNCTION public.enforce_care_appointment_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc record;
  v_fee integer;
  v_mode text;
  v_is_privileged boolean;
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
    NEW.patient_user_id := COALESCE(auth.uid(), NEW.patient_user_id);
    NEW.fee_amount := v_fee;
    NEW.consultation_fee := v_fee;
    NEW.payment_method := COALESCE(NULLIF(NEW.payment_method, ''), 'pay_at_clinic');

    IF NEW.payment_method NOT IN ('pay_at_clinic', 'cashfree', 'razorpay') THEN
      NEW.payment_method := 'pay_at_clinic';
    END IF;

    IF NEW.payment_method IN ('cashfree', 'razorpay') THEN
      NEW.payment_status := 'pending';
      NEW.payment_gateway := NEW.payment_method;
    ELSE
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
$$;

DROP TRIGGER IF EXISTS trg_enforce_care_appointment_insert ON public.care_appointments;
CREATE TRIGGER trg_enforce_care_appointment_insert
  BEFORE INSERT ON public.care_appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_care_appointment_insert();

CREATE OR REPLACE FUNCTION public.protect_care_appointment_payments()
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
    IF NEW.fee_amount IS DISTINCT FROM OLD.fee_amount
      OR NEW.consultation_fee IS DISTINCT FROM OLD.consultation_fee
      OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
      OR NEW.payment_method IS DISTINCT FROM OLD.payment_method
      OR NEW.payment_gateway IS DISTINCT FROM OLD.payment_gateway
      OR NEW.payment_order_id IS DISTINCT FROM OLD.payment_order_id
      OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
      OR NEW.paid_at IS DISTINCT FROM OLD.paid_at
      OR NEW.platform_commission_amount IS DISTINCT FROM OLD.platform_commission_amount
      OR NEW.doctor_net_amount IS DISTINCT FROM OLD.doctor_net_amount
      OR NEW.payout_status IS DISTINCT FROM OLD.payout_status
      OR NEW.payout_reference IS DISTINCT FROM OLD.payout_reference
      OR NEW.payout_settled_at IS DISTINCT FROM OLD.payout_settled_at
    THEN
      RAISE EXCEPTION 'Unauthorized modification of payment or settlement fields';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_care_appointment_payments ON public.care_appointments;
CREATE TRIGGER trg_protect_care_appointment_payments
  BEFORE UPDATE ON public.care_appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_care_appointment_payments();

-- 6. Doctor RPC to mark clinic cash collected (strictly only for own pay_at_clinic visits)
CREATE OR REPLACE FUNCTION public.mark_clinic_fee_collected(p_appointment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_apt record;
BEGIN
  SELECT a.id, a.payment_status, d.user_id
  INTO v_apt
  FROM public.care_appointments a
  JOIN public.care_doctors d ON d.id = a.doctor_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF v_apt.user_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF v_apt.payment_status <> 'pay_at_clinic' THEN
    RAISE EXCEPTION 'Only pay_at_clinic appointments can be marked collected at clinic';
  END IF;

  UPDATE public.care_appointments
  SET payment_status = 'collected_at_clinic',
      paid_at = now()
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.mark_clinic_fee_collected(uuid) TO authenticated;

-- 7. Atomic Admin Payout Settlement RPC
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

  RETURN v_payout_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.settle_doctor_payout(uuid, uuid[], text, text, text, text) TO authenticated;
