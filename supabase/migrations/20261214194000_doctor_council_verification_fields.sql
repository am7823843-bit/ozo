-- Add council verification artifact & metadata columns to care_doctors
ALTER TABLE public.care_doctors
  ADD COLUMN IF NOT EXISTS council_certificate_url text,
  ADD COLUMN IF NOT EXISTS hpr_id text,
  ADD COLUMN IF NOT EXISTS verification_notes text,
  ADD COLUMN IF NOT EXISTS verified_at timestamptz;

-- Helpful lookup indexes for admin verification queue and doctor portal auth
CREATE INDEX IF NOT EXISTS idx_care_doctors_is_verified
  ON public.care_doctors (is_verified);

CREATE INDEX IF NOT EXISTS idx_care_doctors_user_id
  ON public.care_doctors (user_id);
