-- Independent payment configuration for OzoCare (separate from Mart payment_config)
INSERT INTO public.app_settings (key, value)
VALUES (
  'care_payment_config',
  '{
    "online_payment_enabled": false,
    "cashfree_enabled": false,
    "razorpay_enabled": false,
    "pay_at_clinic_enabled": true,
    "care_commission_pct": 5
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;
