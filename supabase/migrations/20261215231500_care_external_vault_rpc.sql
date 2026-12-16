-- Multi-Project Care Vault Storage Metadata & Verified Recording Save RPC

ALTER TABLE public.care_appointments
  ADD COLUMN IF NOT EXISTS recording_storage_project text DEFAULT 'primary';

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
      OR NEW.recording_storage_project IS DISTINCT FROM OLD.recording_storage_project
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

CREATE OR REPLACE FUNCTION public.save_care_appointment_recording(
  p_appointment_id uuid,
  p_storage_project text,
  p_recording_path text,
  p_mime_type text,
  p_duration_sec integer,
  p_size_bytes integer
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_doc_id uuid;
  v_doc_user_id uuid;
  v_expected_prefix text;
BEGIN
  SELECT a.doctor_id, d.user_id
  INTO v_doc_id, v_doc_user_id
  FROM public.care_appointments a
  JOIN public.care_doctors d ON d.id = a.doctor_id
  WHERE a.id = p_appointment_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found';
  END IF;

  IF v_doc_user_id IS DISTINCT FROM auth.uid() AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized to save recording for this appointment';
  END IF;

  IF COALESCE(p_storage_project, '') NOT IN ('primary', 'external_kxc') THEN
    RAISE EXCEPTION 'Invalid storage project reference';
  END IF;

  v_expected_prefix := 'doctor_' || v_doc_id::text || '/' || p_appointment_id::text || '_';
  IF COALESCE(p_recording_path, '') NOT LIKE v_expected_prefix || '%' THEN
    RAISE EXCEPTION 'Invalid recording path';
  END IF;

  UPDATE public.care_appointments
  SET recording_storage_project = p_storage_project,
      recording_path = p_recording_path,
      recording_mime_type = COALESCE(NULLIF(trim(p_mime_type), ''), 'audio/webm'),
      recording_duration_sec = GREATEST(0, COALESCE(p_duration_sec, 0)),
      recording_size_bytes = GREATEST(0, COALESCE(p_size_bytes, 0)),
      recorded_at = now()
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.save_care_appointment_recording(uuid, text, text, text, integer, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.clear_care_appointment_recording(p_appointment_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  UPDATE public.care_appointments
  SET recording_path = NULL,
      recording_mime_type = NULL,
      recording_duration_sec = 0,
      recording_size_bytes = 0,
      recorded_at = NULL
  WHERE id = p_appointment_id;

  RETURN TRUE;
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.clear_care_appointment_recording(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_primary_storage_usage()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, storage
AS $fn$
DECLARE
  v_total_bytes bigint := 0;
  v_care_bytes bigint := 0;
  v_limit_bytes bigint := 209715200; -- 200 MB cap on primary Supabase
BEGIN
  SELECT
    COALESCE(SUM(COALESCE(NULLIF((metadata->>'size'), '')::bigint, 0)), 0),
    COALESCE(SUM(CASE WHEN bucket_id IN ('care-recordings', 'care-documents') THEN COALESCE(NULLIF((metadata->>'size'), '')::bigint, 0) ELSE 0 END), 0)
  INTO v_total_bytes, v_care_bytes
  FROM storage.objects;

  RETURN jsonb_build_object(
    'total_bytes', v_total_bytes,
    'care_bytes', v_care_bytes,
    'limit_bytes', v_limit_bytes,
    'is_primary_full', (v_total_bytes >= v_limit_bytes)
  );
END;
$fn$;

GRANT EXECUTE ON FUNCTION public.get_primary_storage_usage() TO authenticated, anon;
