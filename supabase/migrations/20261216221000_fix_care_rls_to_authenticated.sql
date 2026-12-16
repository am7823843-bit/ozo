-- ============================================================================
-- Fix RLS policies to scope auth.uid()/is_admin() checks `TO authenticated`
-- so `anon` never triggers `permission denied for function is_admin` (42501),
-- and revoke `anon` RPC execute on doctor/trigger-only SECURITY DEFINER functions.
-- ============================================================================

-- care_doctors
DROP POLICY IF EXISTS "Care doctors readable publicly" ON public.care_doctors;
DROP POLICY IF EXISTS "Doctors or admins can insert own profile" ON public.care_doctors;
DROP POLICY IF EXISTS "Doctors or admins can update own profile" ON public.care_doctors;
DROP POLICY IF EXISTS "Only admins can delete doctors" ON public.care_doctors;

CREATE POLICY "Care doctors readable publicly"
  ON public.care_doctors FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Doctors or admins can insert own profile"
  ON public.care_doctors FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR (user_id = (select auth.uid()))
  );

CREATE POLICY "Doctors or admins can update own profile"
  ON public.care_doctors FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR (user_id = (select auth.uid()))
  )
  WITH CHECK (
    public.is_admin()
    OR (user_id = (select auth.uid()))
  );

CREATE POLICY "Only admins can delete doctors"
  ON public.care_doctors FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- care_appointments
DROP POLICY IF EXISTS "Appointments readable by participant doctor or admin" ON public.care_appointments;
DROP POLICY IF EXISTS "Patients can book appointments" ON public.care_appointments;
DROP POLICY IF EXISTS "Appointments updatable by participant doctor or admin" ON public.care_appointments;
DROP POLICY IF EXISTS "Only admins can delete appointments" ON public.care_appointments;

CREATE POLICY "Appointments readable by participant doctor or admin"
  ON public.care_appointments FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR patient_user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_appointments.doctor_id AND d.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Patients can book appointments"
  ON public.care_appointments FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

CREATE POLICY "Appointments updatable by participant doctor or admin"
  ON public.care_appointments FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR patient_user_id = (select auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_appointments.doctor_id AND d.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Only admins can delete appointments"
  ON public.care_appointments FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- care_prescriptions
DROP POLICY IF EXISTS "Prescriptions readable by participant doctor or admin" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Doctors or admins can create prescriptions" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Issuing doctor or admin can update prescriptions" ON public.care_prescriptions;
DROP POLICY IF EXISTS "Only admins can delete prescriptions" ON public.care_prescriptions;

CREATE POLICY "Prescriptions readable by participant doctor or admin"
  ON public.care_prescriptions FOR SELECT
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_prescriptions.doctor_id AND d.user_id = (select auth.uid())
    )
    OR EXISTS (
      SELECT 1 FROM public.care_appointments a
      WHERE a.id = care_prescriptions.appointment_id AND a.patient_user_id = (select auth.uid())
    )
  );

CREATE POLICY "Doctors or admins can create prescriptions"
  ON public.care_prescriptions FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_prescriptions.doctor_id AND d.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Issuing doctor or admin can update prescriptions"
  ON public.care_prescriptions FOR UPDATE
  TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.care_doctors d
      WHERE d.id = care_prescriptions.doctor_id AND d.user_id = (select auth.uid())
    )
  );

CREATE POLICY "Only admins can delete prescriptions"
  ON public.care_prescriptions FOR DELETE
  TO authenticated
  USING (public.is_admin());

-- Lock down doctor-only & trigger functions from direct anon RPC execution
REVOKE ALL ON FUNCTION public.claim_my_doctor_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_my_doctor_profile() TO authenticated;

REVOKE ALL ON FUNCTION public.issue_care_prescription(uuid, text, jsonb, text, date, jsonb, text[], uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_care_prescription(uuid, text, jsonb, text, date, jsonb, text[], uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.save_care_appointment_clinical_notes(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_care_appointment_clinical_notes(uuid, text) TO authenticated;

REVOKE ALL ON FUNCTION public.update_care_call_telemetry(uuid, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_care_call_telemetry(uuid, text, integer) TO authenticated;

REVOKE ALL ON FUNCTION public.check_care_doctor_blocked_date() FROM PUBLIC, anon, authenticated;
