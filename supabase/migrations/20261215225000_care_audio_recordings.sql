-- Private Consultation Audio Recording Vault & Metadata

-- 1. Create private bucket for doctor-patient consultation audio (~1 MB per 5 mins at 24kbps Opus)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'care-recordings',
  'care-recordings',
  false,
  52428800,
  ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = 52428800,
    allowed_mime_types = ARRAY['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav'];

-- 2. Add recording metadata columns to care_appointments
ALTER TABLE public.care_appointments
  ADD COLUMN IF NOT EXISTS recording_path text,
  ADD COLUMN IF NOT EXISTS recording_mime_type text,
  ADD COLUMN IF NOT EXISTS recording_duration_sec integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recording_size_bytes integer DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recorded_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_care_appointments_recorded_at
  ON public.care_appointments (recorded_at DESC)
  WHERE recording_path IS NOT NULL;

-- 3. Protect recording columns from direct client spoofing (only Edge Function service_role or admin can set)
CREATE OR REPLACE FUNCTION public.protect_care_appointment_payments()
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
      OR NEW.recording_path IS DISTINCT FROM OLD.recording_path
      OR NEW.recording_mime_type IS DISTINCT FROM OLD.recording_mime_type
      OR NEW.recording_duration_sec IS DISTINCT FROM OLD.recording_duration_sec
      OR NEW.recording_size_bytes IS DISTINCT FROM OLD.recording_size_bytes
      OR NEW.recorded_at IS DISTINCT FROM OLD.recorded_at
    THEN
      RAISE EXCEPTION 'Unauthorized modification of payment, settlement, or recording fields';
    END IF;
  END IF;

  RETURN NEW;
END;
$fn$;
