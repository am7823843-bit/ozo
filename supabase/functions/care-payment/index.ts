import "jsr:@supabase/functions-js/edge-runtime.d.ts"
import { createClient } from "jsr:@supabase/supabase-js@2"

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-admin-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const DEFAULT_RECEPTION_DESK_PLANS = [
  { id: 'monthly', name: 'Monthly Desk', duration_days: 30, price: 299, badge: 'Starter', enabled: true },
  { id: 'quarterly', name: 'Quarterly Desk', duration_days: 90, price: 749, badge: 'Popular', enabled: true },
  { id: 'yearly', name: 'Annual Desk', duration_days: 365, price: 2499, badge: 'Best Value', enabled: true }
]

function jsonRes(payload: Record<string, any>, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  })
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

function sanitizePhone(phone?: string | null): string {
  const digits = String(phone || '').replace(/\D/g, '')
  if (digits.length >= 10) return digits.slice(-10)
  return '9999999999'
}

const ALLOWED_RETURN_ORIGINS = new Set([
  'https://www.ozosarthi.online',
  'https://ozosarthi.online',
  'https://www.ozomart.store',
  'https://ozomart.store',
])

function resolveReturnOrigin(req: Request, fallback = 'https://www.ozosarthi.online'): string {
  const origin = (req.headers.get('origin') || '').trim().replace(/\/+$/, '')
  if (ALLOWED_RETURN_ORIGINS.has(origin) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) {
    return origin
  }
  return fallback
}

function resolveExpectedDoctorFee(apt: any, doc: any): number {
  const mode = apt.consultation_type || apt.consultation_mode || 'clinic_visit'
  if (mode === 'teleconsult') {
    return Number(doc?.teleconsult_fee || doc?.consultation_fee || 450)
  }
  return Number(doc?.consultation_fee || 500)
}

function resolveSubscriptionPlan(carePaymentConfig: any, planId: string) {
  const configured = Array.isArray(carePaymentConfig?.reception_desk_plans) && carePaymentConfig.reception_desk_plans.length > 0
    ? carePaymentConfig.reception_desk_plans
    : DEFAULT_RECEPTION_DESK_PLANS
  const found = configured.find((p: any) => p.id === planId)
  if (!found) return null
  return {
    id: String(found.id),
    name: String(found.name || found.id),
    duration_days: Math.max(1, Math.round(Number(found.duration_days) || 30)),
    price: Math.max(0, Math.round((Number(found.price) || 0) * 100) / 100),
    enabled: found.enabled !== false
  }
}

interface GatewayEnv {
  cfAppId?: string
  cfSecretKey?: string
  cfMode: string
  cfApiBase: string
  cfHeaders: Record<string, string>
  rzpKeyId?: string
  rzpKeySecret?: string
}

function formatGatewayError(gatewayName: string, rawText: string): string {
  try {
    const parsed = JSON.parse(rawText)
    const msg = parsed?.error?.description || parsed?.message || parsed?.error || ''
    if (String(msg).toLowerCase().includes('transactions are not enabled')) {
      return `${gatewayName} live transactions are not enabled on the merchant account yet. Please activate PG in ${gatewayName} Dashboard or switch gateway in Admin.`
    }
    if (msg) return `${gatewayName}: ${msg}`
  } catch {
    // Non-JSON upstream error
  }
  return `${gatewayName} error: ${rawText}`
}

async function createGatewayOrder(params: {
  gateway: string
  orderId: string
  amount: number
  receipt: string
  customer: { id: string; phone: string; name: string; email: string }
  returnUrl: string
  notes: Record<string, string>
  env: GatewayEnv
}) {
  const { gateway, orderId, amount, receipt, customer, returnUrl, notes, env } = params

  if (gateway === 'cashfree') {
    if (!env.cfAppId || !env.cfSecretKey) {
      return { ok: false, status: 500, error: 'Cashfree secrets are not configured on server' }
    }
    const cfRes = await fetch(`${env.cfApiBase}/orders`, {
      method: 'POST',
      headers: env.cfHeaders,
      body: JSON.stringify({
        order_id: orderId,
        order_amount: amount,
        order_currency: 'INR',
        customer_details: {
          customer_id: customer.id,
          customer_phone: sanitizePhone(customer.phone),
          customer_name: (customer.name || 'OzoCare User').slice(0, 100),
          customer_email: customer.email || 'care@ozomart.store'
        },
        order_meta: { return_url: returnUrl }
      })
    })
    if (!cfRes.ok) {
      const errText = await cfRes.text()
      console.error('[CarePayment] Cashfree create order error:', cfRes.status, 'mode:', env.cfMode, errText)
      return { ok: false, status: 400, error: formatGatewayError('Cashfree', errText) }
    }
    const cfOrder = await cfRes.json()
    return {
      ok: true,
      gateway: 'cashfree',
      paymentOrderId: cfOrder.order_id,
      clientPayload: {
        gateway: 'cashfree',
        cf_mode: env.cfMode === 'production' ? 'production' : 'sandbox',
        payment_session_id: cfOrder.payment_session_id,
        cf_order_id: cfOrder.order_id,
        amount
      }
    }
  }

  if (gateway === 'razorpay') {
    if (!env.rzpKeyId || !env.rzpKeySecret) {
      return { ok: false, status: 500, error: 'Razorpay secrets are not configured on server' }
    }
    const authHeaderRzp = 'Basic ' + btoa(`${env.rzpKeyId}:${env.rzpKeySecret}`)
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': authHeaderRzp
      },
      body: JSON.stringify({
        amount: Math.round(amount * 100),
        currency: 'INR',
        receipt,
        notes
      })
    })
    if (!rzpRes.ok) {
      const errText = await rzpRes.text()
      console.error('[CarePayment] Razorpay create order error:', rzpRes.status, errText)
      return { ok: false, status: 400, error: formatGatewayError('Razorpay', errText) }
    }
    const rzpOrder = await rzpRes.json()
    return {
      ok: true,
      gateway: 'razorpay',
      paymentOrderId: rzpOrder.id,
      clientPayload: {
        gateway: 'razorpay',
        razorpay_order_id: rzpOrder.id,
        key_id: env.rzpKeyId,
        amount
      }
    }
  }

  return { ok: false, status: 400, error: `Unsupported gateway: ${gateway}` }
}

async function verifyGatewayOrder(params: {
  supabaseAdmin: any
  resolvedGateway: string
  expectedOrderId: string
  expectedAmount: number
  body: any
  env: GatewayEnv
}) {
  const { supabaseAdmin, resolvedGateway, expectedOrderId, expectedAmount, body, env } = params

  if (resolvedGateway === 'cashfree') {
    const cfOrderId = body.cfOrderId || expectedOrderId
    if (!cfOrderId || cfOrderId !== expectedOrderId) {
      return { ok: false, status: 400, error: 'Invalid or mismatched Cashfree order ID' }
    }
    if (!env.cfAppId || !env.cfSecretKey) {
      return { ok: false, status: 500, error: 'Cashfree secrets missing on server' }
    }

    const { data: existingVerified } = await supabaseAdmin
      .from('verified_payments')
      .select('id')
      .eq('id', cfOrderId)
      .maybeSingle()

    if (existingVerified) {
      return { ok: false, status: 400, error: 'This payment order was already redeemed' }
    }

    const cfStatusRes = await fetch(`${env.cfApiBase}/orders/${cfOrderId}`, {
      method: 'GET',
      headers: env.cfHeaders
    })
    if (!cfStatusRes.ok) {
      const errText = await cfStatusRes.text()
      console.error('[CarePayment] Cashfree verify order error:', cfStatusRes.status, 'mode:', env.cfMode, errText)
      return { ok: false, status: 400, error: formatGatewayError('Cashfree', errText) }
    }

    const cfOrderData = await cfStatusRes.json()
    if (cfOrderData.order_status !== 'PAID') {
      return { ok: false, status: 400, error: `Payment status is "${cfOrderData.order_status}", not PAID` }
    }

    const paidAmt = parseFloat(cfOrderData.order_amount)
    if (Math.abs(paidAmt - expectedAmount) > 0.01) {
      return { ok: false, status: 400, error: `Amount mismatch: expected ₹${expectedAmount}, paid ₹${paidAmt}` }
    }

    await supabaseAdmin.from('verified_payments').upsert({ id: cfOrderId, amount: paidAmt })
    return { ok: true, verifiedPaymentId: cfOrderId }
  }

  if (resolvedGateway === 'razorpay') {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = body
    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return { ok: false, status: 400, error: 'Missing Razorpay verification fields' }
    }
    if (razorpayOrderId !== expectedOrderId) {
      return { ok: false, status: 400, error: 'Razorpay order ID mismatch' }
    }
    if (!env.rzpKeyId || !env.rzpKeySecret) {
      return { ok: false, status: 500, error: 'Razorpay secrets missing on server' }
    }

    const sigOk = await verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, razorpaySignature, env.rzpKeySecret)
    if (!sigOk) {
      return { ok: false, status: 400, error: 'Invalid Razorpay signature' }
    }

    const { data: existingVerified } = await supabaseAdmin
      .from('verified_payments')
      .select('id')
      .eq('id', razorpayPaymentId)
      .maybeSingle()

    if (existingVerified) {
      return { ok: false, status: 400, error: 'This payment was already redeemed' }
    }

    const authHeaderRzp = 'Basic ' + btoa(`${env.rzpKeyId}:${env.rzpKeySecret}`)
    const payRes = await fetch(`https://api.razorpay.com/v1/payments/${razorpayPaymentId}`, {
      method: 'GET',
      headers: { 'Authorization': authHeaderRzp }
    })
    if (!payRes.ok) {
      return { ok: false, status: 400, error: 'Failed to verify Razorpay payment status' }
    }

    const payData = await payRes.json()
    if (payData.order_id !== razorpayOrderId || (payData.status !== 'captured' && payData.status !== 'authorized')) {
      return { ok: false, status: 400, error: `Payment not captured (status: ${payData.status})` }
    }

    const paidAmt = (Number(payData.amount) || 0) / 100
    if (Math.abs(paidAmt - expectedAmount) > 0.01) {
      return { ok: false, status: 400, error: `Amount mismatch: expected ₹${expectedAmount}, paid ₹${paidAmt}` }
    }

    await supabaseAdmin.from('verified_payments').upsert({ id: razorpayPaymentId, amount: paidAmt })
    return { ok: true, verifiedPaymentId: razorpayPaymentId }
  }

  return { ok: false, status: 400, error: 'Invalid payment gateway' }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json()
    const { action, appointmentId, subscriptionId, planId, gateway } = body

    if (action === 'warmup') {
      return jsonRes({ success: true, warm: true })
    }

    const authHeader = req.headers.get('Authorization') ?? ''
    if (!authHeader) {
      return jsonRes({ success: false, verified: false, error: 'Authorization token is missing' }, 401)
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

    let clientIp = '127.0.0.1'
    const realIp = req.headers.get('x-real-ip')
    if (realIp) {
      clientIp = realIp.trim()
    } else {
      const forwardedFor = req.headers.get('x-forwarded-for')
      if (forwardedFor) clientIp = forwardedFor.split(',')[0].trim()
    }

    const isAppointmentOrder = action === 'create_care_payment_order' && Boolean(appointmentId)
    const isAppointmentAndOrder = action === 'create_appointment_and_order'
    const isAppointmentVerify = action === 'verify_care_payment' && Boolean(appointmentId)
    const appointmentPayload = body.appointmentPayload || {}

    const [
      { data: { user }, error: userError },
      { data: settingsRows },
      aptResult,
      docForComboResult,
      rateLimitResult
    ] = await Promise.all([
      supabaseClient.auth.getUser(),
      action === 'get_gateway_health'
        ? Promise.resolve({ data: null })
        : supabaseAdmin
            .from('app_settings')
            .select('key, value')
            .in('key', ['care_payment_config', 'platform_config']),
      (isAppointmentOrder || isAppointmentVerify)
        ? supabaseAdmin
            .from('care_appointments')
            .select('*, care_doctors(*)')
            .eq('id', appointmentId)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      (isAppointmentAndOrder && appointmentPayload?.doctor_id)
        ? supabaseAdmin
            .from('care_doctors')
            .select('*')
            .eq('id', appointmentPayload.doctor_id)
            .maybeSingle()
        : Promise.resolve({ data: null, error: null }),
      (isAppointmentOrder || isAppointmentAndOrder)
        ? supabaseClient.rpc('check_db_rate_limit', {
            p_action: 'create_care_payment_order',
            p_max_requests: 15,
            p_window_interval: '10 minutes',
            p_ip_address: clientIp
          })
        : Promise.resolve({ error: null })
    ])

    if (userError || !user) {
      return jsonRes({ success: false, verified: false, error: 'Unauthorized access. Please sign in to pay online.' }, 401)
    }

    const cfAppId = Deno.env.get('CASHFREE_APP_ID')
    const cfSecretKey = Deno.env.get('CASHFREE_SECRET_KEY')
    const rawCfMode = (Deno.env.get('CASHFREE_MODE') || '').trim().toLowerCase()
    const looksProdKey = Boolean(cfSecretKey?.startsWith('cfsk_ma_prod_'))
    const looksTestKey = Boolean(cfAppId?.toUpperCase().startsWith('TEST') || cfSecretKey?.startsWith('cfsk_ma_test_'))
    const cfMode = looksProdKey
      ? 'production'
      : looksTestKey
        ? 'sandbox'
        : (rawCfMode === 'production' ? 'production' : 'sandbox')
    const rzpKeyId = Deno.env.get('RAZORPAY_KEY_ID')
    const rzpKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET')
    const returnOrigin = resolveReturnOrigin(req, 'https://www.ozosarthi.online')

    const env: GatewayEnv = {
      cfAppId,
      cfSecretKey,
      cfMode,
      cfApiBase: cfMode === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg',
      cfHeaders: {
        'Content-Type': 'application/json',
        'x-client-id': cfAppId ?? '',
        'x-client-secret': cfSecretKey ?? '',
        'x-api-version': '2023-08-01'
      },
      rzpKeyId,
      rzpKeySecret
    }

    // ── ACTION: get_gateway_health ────────────────────────────────────
    if (action === 'get_gateway_health') {
      const { data: isAdmin } = await supabaseClient.rpc('is_admin')
      if (!isAdmin) {
        return jsonRes({ success: false, error: 'Admin privileges required' }, 403)
      }
      return jsonRes({
        success: true,
        cashfree: {
          configured: Boolean(cfAppId && cfSecretKey),
          mode: cfMode === 'production' ? 'production' : 'sandbox'
        },
        razorpay: {
          configured: Boolean(rzpKeyId && rzpKeySecret),
          mode: rzpKeyId?.startsWith('rzp_live_') ? 'production' : 'sandbox'
        }
      })
    }

    const carePaymentConfig = settingsRows?.find((s: any) => s.key === 'care_payment_config')?.value || {}
    const platformConfig = settingsRows?.find((s: any) => s.key === 'platform_config')?.value || {}

    // ── ACTION: create_doctor_subscription_order ─────────────────────
    if (action === 'create_doctor_subscription_order') {
      const { data: doctor, error: docErr } = await supabaseAdmin
        .from('care_doctors')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()

      if (docErr || !doctor) {
        return jsonRes({ success: false, error: 'Doctor profile not found for this account' }, 404)
      }

      if (carePaymentConfig.reception_desk_addon_enabled === false) {
        return jsonRes({ success: false, error: 'Clinic Reception Desk subscription is currently disabled by Admin' }, 400)
      }

      const plan = resolveSubscriptionPlan(carePaymentConfig, String(planId || 'monthly'))
      if (!plan || !plan.enabled) {
        return jsonRes({ success: false, error: 'Selected subscription plan is invalid or disabled' }, 400)
      }
      if (plan.price < 1) {
        return jsonRes({ success: false, error: 'Plan price must be at least ₹1 for online payment. Contact Admin for free grant.' }, 400)
      }

      const { error: limitError } = await supabaseClient.rpc('check_db_rate_limit', {
        p_action: 'create_doctor_subscription_order',
        p_max_requests: 15,
        p_window_interval: '10 minutes',
        p_ip_address: clientIp
      })
      if (limitError) {
        const msg = String(limitError.message || '')
        if (msg.toLowerCase().includes('rate limit')) {
          return jsonRes({ success: false, error: 'Too many subscription attempts. Please wait a couple of minutes and try again.' }, 429)
        }
        console.warn('[CarePayment] Rate limit check warning:', msg)
      }

      // Resolve active server gateway (supports admin-configured Razorpay or Cashfree even if patient prepaid is off)
      const resolvedGateway = gateway ||
        (carePaymentConfig.razorpay_enabled && rzpKeyId && rzpKeySecret ? 'razorpay'
          : carePaymentConfig.cashfree_enabled && cfAppId && cfSecretKey ? 'cashfree'
          : (rzpKeyId && rzpKeySecret ? 'razorpay' : (cfAppId && cfSecretKey ? 'cashfree' : '')))

      if (!resolvedGateway) {
        return jsonRes({ success: false, error: 'No online payment gateway is configured on the server' }, 400)
      }

      const { data: subRow, error: subInsertErr } = await supabaseAdmin
        .from('care_doctor_subscriptions')
        .insert([{
          doctor_id: doctor.id,
          plan_id: plan.id,
          plan_name: plan.name,
          duration_days: plan.duration_days,
          amount: plan.price,
          gateway: resolvedGateway,
          payment_status: 'pending'
        }])
        .select('*')
        .single()

      if (subInsertErr || !subRow) {
        return jsonRes({ success: false, error: subInsertErr?.message || 'Could not initialize subscription order' }, 500)
      }

      const newCfOrderId = `DOCSUB_CF_${subRow.id.substring(0, 8)}_${Date.now()}`
      const orderRes = await createGatewayOrder({
        gateway: resolvedGateway,
        orderId: newCfOrderId,
        amount: plan.price,
        receipt: `DOCSUB-${subRow.id.substring(0, 8)}`,
        customer: {
          id: doctor.id,
          phone: doctor.phone || '9999999999',
          name: doctor.full_name || 'OzoCare Doctor',
          email: doctor.email || user.email || 'care@ozomart.store'
        },
        returnUrl: `${resolveReturnOrigin(req, 'https://ozomart.store')}/doctor?sub_cf_order=${newCfOrderId}&sub_id=${subRow.id}&order_id={order_id}`,
        notes: {
          type: 'reception_desk_subscription',
          subscription_id: subRow.id,
          doctor_id: doctor.id,
          plan_id: plan.id
        },
        env
      })

      if (!orderRes.ok) {
        await supabaseAdmin
          .from('care_doctor_subscriptions')
          .update({ payment_status: 'failed' })
          .eq('id', subRow.id)
        return jsonRes({ success: false, error: orderRes.error }, orderRes.status || 400)
      }

      await supabaseAdmin
        .from('care_doctor_subscriptions')
        .update({ payment_order_id: orderRes.paymentOrderId })
        .eq('id', subRow.id)

      return jsonRes({
        success: true,
        subscriptionId: subRow.id,
        plan,
        ...(orderRes.clientPayload || {})
      })
    }

    // ── ACTION: verify_doctor_subscription_payment ───────────────────
    if (action === 'verify_doctor_subscription_payment') {
      const cfOrderLookup = body.cfOrderId || ''
      if (!subscriptionId && !cfOrderLookup) {
        return jsonRes({ verified: false, error: 'subscriptionId or cfOrderId is required' }, 400)
      }

      const subQuery = supabaseAdmin
        .from('care_doctor_subscriptions')
        .select('*, care_doctors(*)')
      const { data: subRow, error: subErr } = await (subscriptionId
        ? subQuery.eq('id', subscriptionId).maybeSingle()
        : subQuery.eq('payment_order_id', cfOrderLookup).maybeSingle())

      if (subErr || !subRow || !subRow.care_doctors) {
        return jsonRes({ verified: false, error: 'Subscription order or doctor record not found' }, 404)
      }

      if (subRow.care_doctors.user_id !== user.id) {
        return jsonRes({ verified: false, error: 'Forbidden: subscription does not belong to your doctor account' }, 403)
      }

      if (subRow.payment_status === 'paid') {
        return jsonRes({ verified: false, error: 'This subscription payment has already been verified' }, 400)
      }

      const resolvedGateway = gateway || subRow.gateway
      const verifyRes = await verifyGatewayOrder({
        supabaseAdmin,
        resolvedGateway,
        expectedOrderId: subRow.payment_order_id || '',
        expectedAmount: Math.round(Number(subRow.amount) * 100) / 100,
        body,
        env
      })

      if (!verifyRes.ok) {
        return jsonRes({ verified: false, error: verifyRes.error }, verifyRes.status || 400)
      }

      const nowMs = Date.now()
      const currentExpiryMs = subRow.care_doctors.reception_desk_expires_at
        ? new Date(subRow.care_doctors.reception_desk_expires_at).getTime()
        : 0
      const baseMs = Math.max(nowMs, currentExpiryMs)
      const startsAtIso = new Date(nowMs).toISOString()
      const expiresAtIso = new Date(baseMs + Number(subRow.duration_days) * 86400000).toISOString()

      const { data: updatedSub, error: updSubErr } = await supabaseAdmin
        .from('care_doctor_subscriptions')
        .update({
          payment_status: 'paid',
          payment_id: verifyRes.verifiedPaymentId,
          starts_at: startsAtIso,
          expires_at: expiresAtIso,
          paid_at: startsAtIso
        })
        .eq('id', subRow.id)
        .select('*')
        .single()

      if (updSubErr) {
        return jsonRes({ verified: false, error: updSubErr.message }, 500)
      }

      const { data: updatedDoctor, error: updDocErr } = await supabaseAdmin
        .from('care_doctors')
        .update({
          reception_desk_plan_id: subRow.plan_id,
          reception_desk_expires_at: expiresAtIso,
          show_reception_contact: true
        })
        .eq('id', subRow.doctor_id)
        .select('*')
        .single()

      if (updDocErr) {
        return jsonRes({ verified: false, error: updDocErr.message }, 500)
      }

      return jsonRes({
        verified: true,
        payment_id: verifyRes.verifiedPaymentId,
        gateway: resolvedGateway,
        subscription: updatedSub,
        doctor: updatedDoctor
      })
    }

    // ── ACTION: create_appointment_and_order (Single-Trip Fast Checkout) ──
    if (action === 'create_appointment_and_order') {
      const { error: limitError } = rateLimitResult
      if (limitError) {
        const msg = String(limitError.message || '')
        if (msg.toLowerCase().includes('rate limit')) {
          return jsonRes({ success: false, error: 'Too many payment attempts. Please wait a couple of minutes and try again.' }, 429)
        }
        console.warn('[CarePayment] Order rate limit warning:', msg)
      }

      if (!carePaymentConfig.online_payment_enabled) {
        return jsonRes({ success: false, error: 'OzoCare online payments are currently turned OFF in Care Payouts settings' }, 400)
      }

      const resolvedGateway = gateway || (carePaymentConfig.cashfree_enabled ? 'cashfree' : (carePaymentConfig.razorpay_enabled ? 'razorpay' : ''))
      if (!resolvedGateway) {
        return jsonRes({ success: false, error: 'No online payment gateway is enabled for OzoCare' }, 400)
      }
      if (resolvedGateway === 'cashfree' && !carePaymentConfig.cashfree_enabled) {
        return jsonRes({ success: false, error: 'Cashfree gateway is disabled for OzoCare' }, 400)
      }
      if (resolvedGateway === 'razorpay' && !carePaymentConfig.razorpay_enabled) {
        return jsonRes({ success: false, error: 'Razorpay gateway is disabled for OzoCare' }, 400)
      }

      const { data: doc, error: docErr } = docForComboResult
      if (docErr || !doc) {
        return jsonRes({ success: false, error: 'Doctor record not found' }, 404)
      }

      const expectedAmount = Math.round(
        resolveExpectedDoctorFee({ consultation_type: appointmentPayload.consultation_type }, doc) * 100
      ) / 100
      if (expectedAmount <= 0) {
        return jsonRes({ success: false, error: 'Consultation fee must be greater than zero for online payment' }, 400)
      }

      const appointmentNumber = `CARE-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`
      const meetingRoomId = `care-room-${appointmentNumber.toLowerCase()}`
      const rpcPayload = {
        ...appointmentPayload,
        patient_user_id: user.id,
        slot_time: appointmentPayload.time_slot || appointmentPayload.slot_time,
        time_slot: appointmentPayload.time_slot || appointmentPayload.slot_time,
        consultation_mode: appointmentPayload.consultation_type || appointmentPayload.consultation_mode || 'clinic_visit',
        consultation_type: appointmentPayload.consultation_type || appointmentPayload.consultation_mode || 'clinic_visit',
        fee_amount: expectedAmount,
        consultation_fee: expectedAmount,
        symptoms_description: appointmentPayload.symptoms || appointmentPayload.symptoms_description || 'General Health Consultation',
        symptoms: appointmentPayload.symptoms || appointmentPayload.symptoms_description || 'General Health Consultation',
        payment_method: resolvedGateway,
        appointment_number: appointmentNumber,
        meeting_room_id: meetingRoomId,
        attachments: appointmentPayload.attachments || []
      }

      const { data: apt, error: rpcErr } = await supabaseClient.rpc('create_care_appointment', {
        p_payload: rpcPayload
      })

      if (rpcErr || !apt) {
        console.error('[CarePayment] create_care_appointment RPC error:', rpcErr?.message)
        return jsonRes({ success: false, error: rpcErr?.message || 'Could not reserve appointment slot' }, 400)
      }

      const newCfOrderId = `CARE_CF_${apt.id.substring(0, 8)}_${Date.now()}`
      const orderRes = await createGatewayOrder({
        gateway: resolvedGateway,
        orderId: newCfOrderId,
        amount: expectedAmount,
        receipt: apt.appointment_number || `CARE-${apt.id.substring(0, 8)}`,
        customer: {
          id: user.id,
          phone: apt.patient_phone || appointmentPayload.patient_phone || '9999999999',
          name: apt.patient_name || appointmentPayload.patient_name || 'OzoCare Patient',
          email: user.email || 'care@ozomart.store'
        },
        returnUrl: `${returnOrigin}/care/my-appointments?cf_order_id=${newCfOrderId}&order_id={order_id}`,
        notes: {
          appointment_id: apt.id,
          doctor_id: apt.doctor_id
        },
        env
      })

      if (!orderRes.ok) {
        await supabaseAdmin
          .from('care_appointments')
          .update({ status: 'cancelled' })
          .eq('id', apt.id)
        return jsonRes({ success: false, error: orderRes.error }, orderRes.status || 400)
      }

      await supabaseAdmin
        .from('care_appointments')
        .update({
          payment_method: resolvedGateway,
          payment_gateway: resolvedGateway,
          payment_order_id: orderRes.paymentOrderId,
          patient_user_id: user.id
        })
        .eq('id', apt.id)

      return jsonRes({
        success: true,
        appointment: {
          ...apt,
          payment_method: resolvedGateway,
          payment_gateway: resolvedGateway,
          payment_order_id: orderRes.paymentOrderId
        },
        ...(orderRes.clientPayload || {})
      })
    }

    // ── APPOINTMENT ACTIONS REQUIRE appointmentId ─────────────────────
    if (!appointmentId) {
      return jsonRes({ success: false, verified: false, error: 'appointmentId is required' }, 400)
    }

    const { data: apt, error: aptError } = aptResult

    if (aptError || !apt || !apt.care_doctors) {
      return jsonRes({ success: false, verified: false, error: 'Appointment or doctor record not found' }, 404)
    }

    if (apt.patient_user_id && apt.patient_user_id !== user.id) {
      return jsonRes({ success: false, verified: false, error: 'Forbidden: appointment belongs to another user' }, 403)
    }

    if (apt.status === 'cancelled') {
      return jsonRes({ success: false, verified: false, error: 'Cannot pay for a cancelled appointment' }, 400)
    }

    if (apt.payment_status === 'paid') {
      return jsonRes({ success: false, verified: false, error: 'This appointment is already paid' }, 400)
    }

    const expectedAmount = Math.round(resolveExpectedDoctorFee(apt, apt.care_doctors) * 100) / 100
    if (expectedAmount <= 0) {
      return jsonRes({ success: false, verified: false, error: 'Consultation fee must be greater than zero for online payment' }, 400)
    }

    // ── ACTION: create_care_payment_order ────────────────────────────
    if (action === 'create_care_payment_order') {
      const { error: limitError } = rateLimitResult
      if (limitError) {
        const msg = String(limitError.message || '')
        if (msg.toLowerCase().includes('rate limit')) {
          return jsonRes({ success: false, error: 'Too many payment attempts. Please wait a couple of minutes and try again.' }, 429)
        }
        console.warn('[CarePayment] Order rate limit warning:', msg)
      }

      if (!carePaymentConfig.online_payment_enabled) {
        return jsonRes({ success: false, error: 'OzoCare online payments are currently turned OFF in Care Payouts settings' }, 400)
      }

      const resolvedGateway = gateway || (carePaymentConfig.cashfree_enabled ? 'cashfree' : (carePaymentConfig.razorpay_enabled ? 'razorpay' : ''))
      if (!resolvedGateway) {
        return jsonRes({ success: false, error: 'No online payment gateway is enabled for OzoCare' }, 400)
      }

      if (resolvedGateway === 'cashfree' && !carePaymentConfig.cashfree_enabled) {
        return jsonRes({ success: false, error: 'Cashfree gateway is disabled for OzoCare' }, 400)
      }
      if (resolvedGateway === 'razorpay' && !carePaymentConfig.razorpay_enabled) {
        return jsonRes({ success: false, error: 'Razorpay gateway is disabled for OzoCare' }, 400)
      }

      const newCfOrderId = `CARE_CF_${apt.id.substring(0, 8)}_${Date.now()}`
      const orderRes = await createGatewayOrder({
        gateway: resolvedGateway,
        orderId: newCfOrderId,
        amount: expectedAmount,
        receipt: apt.appointment_number || `CARE-${apt.id.substring(0, 8)}`,
        customer: {
          id: user.id,
          phone: apt.patient_phone || '9999999999',
          name: apt.patient_name || 'OzoCare Patient',
          email: user.email || 'care@ozomart.store'
        },
        returnUrl: `${returnOrigin}/care/my-appointments?cf_order_id=${newCfOrderId}&order_id={order_id}`,
        notes: {
          appointment_id: apt.id,
          doctor_id: apt.doctor_id
        },
        env
      })

      if (!orderRes.ok) {
        return jsonRes({ success: false, error: orderRes.error }, orderRes.status || 400)
      }

      await supabaseAdmin
        .from('care_appointments')
        .update({
          payment_method: resolvedGateway,
          payment_gateway: resolvedGateway,
          payment_order_id: orderRes.paymentOrderId,
          patient_user_id: user.id
        })
        .eq('id', apt.id)

      return jsonRes({
        success: true,
        ...(orderRes.clientPayload || {})
      })
    }

    // ── ACTION: verify_care_payment ──────────────────────────────────
    if (action === 'verify_care_payment') {
      const resolvedGateway = gateway || apt.payment_gateway || apt.payment_method
      const verifyRes = await verifyGatewayOrder({
        supabaseAdmin,
        resolvedGateway,
        expectedOrderId: apt.payment_order_id || '',
        expectedAmount,
        body,
        env
      })

      if (!verifyRes.ok) {
        return jsonRes({ verified: false, error: verifyRes.error }, verifyRes.status || 400)
      }

      const proFeatures = carePaymentConfig.clinic_pro_features || {}
      const docHasPro = Boolean(
        apt.care_doctors.reception_desk_expires_at &&
        new Date(apt.care_doctors.reception_desk_expires_at).getTime() > Date.now()
      )
      const commissionPct = Number(
        apt.care_doctors.commission_pct ??
        (docHasPro && proFeatures.pro_reduced_commission_enabled !== false
          ? (proFeatures.pro_commission_pct ?? 2)
          : (carePaymentConfig.care_commission_pct ??
             platformConfig.care_commission_pct ??
             platformConfig.global_commission_pct ??
             5))
      )
      const roundedExpected = Math.round(expectedAmount * 100) / 100
      const commissionAmount = Math.round(((roundedExpected * commissionPct) / 100) * 100) / 100
      const doctorNetAmount = Math.max(0, Math.round((roundedExpected - commissionAmount) * 100) / 100)

      const { data: updatedApt, error: updErr } = await supabaseAdmin
        .from('care_appointments')
        .update({
          payment_status: 'paid',
          payment_id: verifyRes.verifiedPaymentId,
          paid_at: new Date().toISOString(),
          fee_amount: roundedExpected,
          consultation_fee: roundedExpected,
          platform_commission_amount: commissionAmount,
          doctor_net_amount: doctorNetAmount,
          payout_status: 'unpaid'
        })
        .eq('id', apt.id)
        .select('*, care_doctors(*)')
        .single()

      if (updErr) {
        return jsonRes({ verified: false, error: updErr.message }, 500)
      }

      return jsonRes({
        verified: true,
        payment_id: verifyRes.verifiedPaymentId,
        gateway: resolvedGateway,
        appointment: updatedApt,
        commission_amount: commissionAmount,
        doctor_net_amount: doctorNetAmount
      })
    }

    return jsonRes({ success: false, error: `Unknown action: ${action}` }, 400)
  } catch (err: any) {
    console.error('[CarePayment] Unhandled error:', err)
    return jsonRes({ success: false, verified: false, error: err.message || 'Server error' }, 500)
  }
})
