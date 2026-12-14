import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

async function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): Promise<boolean> {
  try {
    const encoder = new TextEncoder()
    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"]
    )
    const sigBuffer = await crypto.subtle.sign(
      "HMAC",
      key,
      encoder.encode(`${orderId}|${paymentId}`)
    )
    const generated = Array.from(new Uint8Array(sigBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('')
    return generated === signature
  } catch (err) {
    console.error('[CarePayment] HMAC verify error:', err)
    return false
  }
}

function resolveExpectedDoctorFee(apt: any, doc: any): number {
  const mode = apt.consultation_type || apt.consultation_mode || 'clinic_visit'
  if (mode === 'teleconsult') {
    return Number(doc?.teleconsult_fee || doc?.consultation_fee || 450)
  }
  return Number(doc?.consultation_fee || 500)
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization') ?? ''
    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Authorization token is missing' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey)

    const xAdminToken = req.headers.get('x-admin-token') ?? ''
    const supabaseClient = createClient(
      supabaseUrl,
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      {
        global: {
          headers: xAdminToken
            ? { Authorization: authHeader, 'x-admin-token': xAdminToken }
            : { Authorization: authHeader }
        }
      }
    )

    const { data: { user }, error: userError } = await supabaseClient.auth.getUser()
    if (userError || !user) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Unauthorized access. Please sign in to pay online.' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cfAppId = Deno.env.get('CASHFREE_APP_ID')
    const cfSecretKey = Deno.env.get('CASHFREE_SECRET_KEY')
    const cfMode = Deno.env.get('CASHFREE_MODE') || 'sandbox'
    const rzpKeyId = Deno.env.get('RAZORPAY_KEY_ID')
    const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET')

    let clientIp = '127.0.0.1'
    const realIp = req.headers.get('x-real-ip')
    if (realIp) {
      clientIp = realIp.trim()
    } else {
      const forwardedFor = req.headers.get('x-forwarded-for')
      if (forwardedFor) clientIp = forwardedFor.split(',')[0].trim()
    }

    const body = await req.json()
    const { action, appointmentId, gateway } = body

    // ── ACTION: get_gateway_health (Admin-only safe status check) ──
    if (action === 'get_gateway_health') {
      const { data: isAdmin } = await supabaseClient.rpc('is_admin')
      if (!isAdmin) {
        return new Response(
          JSON.stringify({ success: false, error: 'Admin privileges required' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          cashfree: {
            configured: Boolean(cfAppId && cfSecretKey),
            mode: cfMode === 'production' ? 'production' : 'sandbox'
          },
          razorpay: {
            configured: Boolean(rzpKeyId && rzpKeySecret),
            mode: rzpKeyId?.startsWith('rzp_live_') ? 'production' : 'sandbox'
          }
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (!appointmentId) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'appointmentId is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Load appointment + authoritative doctor record
    const { data: apt, error: aptError } = await supabaseAdmin
      .from('care_appointments')
      .select('*, care_doctors(*)')
      .eq('id', appointmentId)
      .maybeSingle()

    if (aptError || !apt || !apt.care_doctors) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Appointment or doctor record not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (apt.patient_user_id && apt.patient_user_id !== user.id) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Forbidden: appointment belongs to another user' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (apt.status === 'cancelled') {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Cannot pay for a cancelled appointment' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    if (apt.payment_status === 'paid') {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'This appointment is already paid' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Fetch platform & payment settings
    const { data: settingsRows } = await supabaseAdmin
      .from('app_settings')
      .select('key, value')
      .in('key', ['care_payment_config', 'platform_config'])

    const carePaymentConfig = settingsRows?.find((s: any) => s.key === 'care_payment_config')?.value || {}
    const platformConfig = settingsRows?.find((s: any) => s.key === 'platform_config')?.value || {}

    const expectedAmount = Math.round(resolveExpectedDoctorFee(apt, apt.care_doctors) * 100) / 100
    if (expectedAmount <= 0) {
      return new Response(
        JSON.stringify({ success: false, verified: false, error: 'Consultation fee must be greater than zero for online payment' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const cfApiBase = cfMode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg'
    const cfHeaders = {
      'Content-Type': 'application/json',
      'x-client-id': cfAppId ?? '',
      'x-client-secret': cfSecretKey ?? '',
      'x-api-version': '2023-08-01'
    }

    // ── ACTION: create_care_payment_order ───────────────────────
    if (action === 'create_care_payment_order') {
      const { error: limitError } = await supabaseClient.rpc('check_db_rate_limit', {
        p_action: 'create_payment_order',
        p_max_requests: 5,
        p_window_interval: '10 minutes',
        p_ip_address: clientIp
      })

      if (limitError) {
        return new Response(
          JSON.stringify({ success: false, error: 'Rate limit exceeded. Please try again in a few minutes.' }),
          { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (!carePaymentConfig.online_payment_enabled) {
        return new Response(
          JSON.stringify({ success: false, error: 'OzoCare online payments are currently turned OFF in Care Payouts settings' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      const resolvedGateway = gateway || (carePaymentConfig.cashfree_enabled ? 'cashfree' : (carePaymentConfig.razorpay_enabled ? 'razorpay' : ''))
      if (!resolvedGateway) {
        return new Response(
          JSON.stringify({ success: false, error: 'No online payment gateway is enabled for OzoCare' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (resolvedGateway === 'cashfree') {
        if (!carePaymentConfig.cashfree_enabled) {
          return new Response(
            JSON.stringify({ success: false, error: 'Cashfree gateway is disabled for OzoCare' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (!cfAppId || !cfSecretKey) {
          return new Response(
            JSON.stringify({ success: false, error: 'Cashfree secrets are not configured on server' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const newCfOrderId = `CARE_CF_${apt.id.substring(0, 8)}_${Date.now()}`
        const cfRes = await fetch(`${cfApiBase}/orders`, {
          method: 'POST',
          headers: cfHeaders,
          body: JSON.stringify({
            order_id: newCfOrderId,
            order_amount: expectedAmount,
            order_currency: 'INR',
            customer_details: {
              customer_id: user.id,
              customer_phone: apt.patient_phone || '9999999999',
              customer_name: apt.patient_name || 'OzoCare Patient',
              customer_email: user.email || 'care@ozomart.store'
            },
            order_meta: {
              return_url: `https://ozomart.store/care/my-appointments?cf_order_id=${newCfOrderId}`
            }
          })
        })

        if (!cfRes.ok) {
          const errText = await cfRes.text()
          return new Response(
            JSON.stringify({ success: false, error: `Cashfree error: ${errText}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const cfOrder = await cfRes.json()
        await supabaseAdmin
          .from('care_appointments')
          .update({
            payment_method: 'cashfree',
            payment_gateway: 'cashfree',
            payment_order_id: cfOrder.order_id,
            patient_user_id: user.id
          })
          .eq('id', apt.id)

        return new Response(
          JSON.stringify({
            success: true,
            gateway: 'cashfree',
            cf_mode: cfMode === 'production' ? 'production' : 'sandbox',
            payment_session_id: cfOrder.payment_session_id,
            cf_order_id: cfOrder.order_id,
            amount: expectedAmount
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      if (resolvedGateway === 'razorpay') {
        if (!carePaymentConfig.razorpay_enabled) {
          return new Response(
            JSON.stringify({ success: false, error: 'Razorpay gateway is disabled for OzoCare' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (!rzpKeyId || !rzpKeySecret) {
          return new Response(
            JSON.stringify({ success: false, error: 'Razorpay secrets are not configured on server' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const authHeaderRzp = 'Basic ' + btoa(`${rzpKeyId}:${rzpKeySecret}`)
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': authHeaderRzp
          },
          body: JSON.stringify({
            amount: Math.round(expectedAmount * 100),
            currency: 'INR',
            receipt: apt.appointment_number || `CARE-${apt.id.substring(0, 8)}`,
            notes: {
              appointment_id: apt.id,
              doctor_id: apt.doctor_id
            }
          })
        })

        if (!rzpRes.ok) {
          const errText = await rzpRes.text()
          return new Response(
            JSON.stringify({ success: false, error: `Razorpay error: ${errText}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const rzpOrder = await rzpRes.json()
        await supabaseAdmin
          .from('care_appointments')
          .update({
            payment_method: 'razorpay',
            payment_gateway: 'razorpay',
            payment_order_id: rzpOrder.id,
            patient_user_id: user.id
          })
          .eq('id', apt.id)

        return new Response(
          JSON.stringify({
            success: true,
            gateway: 'razorpay',
            razorpay_order_id: rzpOrder.id,
            key_id: rzpKeyId,
            amount: expectedAmount
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({ success: false, error: `Unsupported gateway: ${resolvedGateway}` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // ── ACTION: verify_care_payment ─────────────────────────────
    if (action === 'verify_care_payment') {
      const resolvedGateway = gateway || apt.payment_gateway || apt.payment_method
      let verifiedPaymentId = ''

      if (resolvedGateway === 'cashfree') {
        const cfOrderId = body.cfOrderId || apt.payment_order_id
        if (!cfOrderId || cfOrderId !== apt.payment_order_id) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Invalid or mismatched Cashfree order ID' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (!cfAppId || !cfSecretKey) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Cashfree secrets missing on server' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const { data: existingVerified } = await supabaseAdmin
          .from('verified_payments')
          .select('id')
          .eq('id', cfOrderId)
          .maybeSingle()

        if (existingVerified) {
          return new Response(
            JSON.stringify({ verified: false, error: 'This payment order was already redeemed' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const cfStatusRes = await fetch(`${cfApiBase}/orders/${cfOrderId}`, {
          method: 'GET',
          headers: cfHeaders
        })
        if (!cfStatusRes.ok) {
          const errText = await cfStatusRes.text()
          return new Response(
            JSON.stringify({ verified: false, error: `Cashfree verify error: ${errText}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const cfOrderData = await cfStatusRes.json()
        if (cfOrderData.order_status !== 'PAID') {
          return new Response(
            JSON.stringify({ verified: false, error: `Payment status is "${cfOrderData.order_status}", not PAID` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const paidAmt = parseFloat(cfOrderData.order_amount)
        if (Math.abs(paidAmt - expectedAmount) > 0.01) {
          return new Response(
            JSON.stringify({ verified: false, error: `Amount mismatch: expected ₹${expectedAmount}, paid ₹${paidAmt}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        verifiedPaymentId = cfOrderId
        await supabaseAdmin.from('verified_payments').upsert({ id: verifiedPaymentId, amount: paidAmt })
      } else if (resolvedGateway === 'razorpay') {
        const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body
        if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Missing Razorpay verification fields' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (razorpayOrderId !== apt.payment_order_id) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Razorpay order ID mismatch' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }
        if (!rzpKeyId || !rzpKeySecret) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Razorpay secrets missing on server' }),
            { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const sigOk = await verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, rzpKeySecret)
        if (!sigOk) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Invalid Razorpay signature' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const { data: existingVerified } = await supabaseAdmin
          .from('verified_payments')
          .select('id')
          .eq('id', razorpayPaymentId)
          .maybeSingle()

        if (existingVerified) {
          return new Response(
            JSON.stringify({ verified: false, error: 'This payment was already redeemed' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const authHeaderRzp = 'Basic ' + btoa(`${rzpKeyId}:${rzpKeySecret}`)
        const payRes = await fetch(`https://api.razorpay.com/v1/payments/${razorpayPaymentId}`, {
          method: 'GET',
          headers: { 'Authorization': authHeaderRzp }
        })
        if (!payRes.ok) {
          return new Response(
            JSON.stringify({ verified: false, error: 'Failed to verify Razorpay payment status' }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const payData = await payRes.json()
        if (payData.order_id !== razorpayOrderId || (payData.status !== 'captured' && payData.status !== 'authorized')) {
          return new Response(
            JSON.stringify({ verified: false, error: `Payment not captured (status: ${payData.status})` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        const paidAmt = (Number(payData.amount) || 0) / 100
        if (Math.abs(paidAmt - expectedAmount) > 0.01) {
          return new Response(
            JSON.stringify({ verified: false, error: `Amount mismatch: expected ₹${expectedAmount}, paid ₹${paidAmt}` }),
            { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        verifiedPaymentId = razorpayPaymentId
        await supabaseAdmin.from('verified_payments').upsert({ id: verifiedPaymentId, amount: paidAmt })
      } else {
        return new Response(
          JSON.stringify({ verified: false, error: 'Invalid payment gateway' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      // Compute commission & doctor net payable
      const commissionPct = Number(
        apt.care_doctors.commission_pct ??
        carePaymentConfig.care_commission_pct ??
        platformConfig.care_commission_pct ??
        platformConfig.global_commission_pct ??
        5
      )
      const commissionAmount = Math.round((expectedAmount * commissionPct) / 100)
      const doctorNetAmount = Math.max(0, Math.round(expectedAmount) - commissionAmount)

      const { data: updatedApt, error: updErr } = await supabaseAdmin
        .from('care_appointments')
        .update({
          payment_status: 'paid',
          payment_id: verifiedPaymentId,
          paid_at: new Date().toISOString(),
          fee_amount: Math.round(expectedAmount),
          consultation_fee: Math.round(expectedAmount),
          platform_commission_amount: commissionAmount,
          doctor_net_amount: doctorNetAmount,
          payout_status: 'unpaid'
        })
        .eq('id', apt.id)
        .select('*, care_doctors(*)')
        .single()

      if (updErr) {
        return new Response(
          JSON.stringify({ verified: false, error: updErr.message }),
          { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      return new Response(
        JSON.stringify({
          verified: true,
          payment_id: verifiedPaymentId,
          gateway: resolvedGateway,
          appointment: updatedApt,
          commission_amount: commissionAmount,
          doctor_net_amount: doctorNetAmount
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({ success: false, error: `Unknown action: ${action}` }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err: any) {
    console.error('[CarePayment] Unhandled error:', err)
    return new Response(
      JSON.stringify({ success: false, verified: false, error: err.message || 'Server error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})
