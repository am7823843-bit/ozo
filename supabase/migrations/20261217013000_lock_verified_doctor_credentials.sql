-- Enforce database-level immutability on verified medical credentials for care_doctors
-- Admins (public.is_admin()) and service_role remain privileged and can edit all doctor fields cleanly.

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
        NEW.full_name := OLD.full_name;
        NEW.qualification := OLD.qualification;
        NEW.specialty_slug := OLD.specialty_slug;
        NEW.experience_years := OLD.experience_years;
        NEW.council_registration_number := OLD.council_registration_number;
        NEW.council_state := OLD.council_state;
        NEW.hpr_id := OLD.hpr_id;
        NEW.council_certificate_url := OLD.council_certificate_url;
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
