import { create } from 'zustand'
import { supabase } from '../lib/supabase'
import { getTodayISTDate } from '../utils/doctorSchedule'
import { normalizeReceptionConfig, hasActiveReceptionSubscription } from '../utils/receptionSubscription'
import toast from 'react-hot-toast'

function loadPaymentScript(src, globalKey) {
  return new Promise((resolve, reject) => {
    if (window[globalKey]) return resolve(true)
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = () => resolve(true)
    script.onerror = () => reject(new Error(`Failed to load ${globalKey} SDK`))
    document.body.appendChild(script)
  })
}

async function notifyPatientPush({ userId, title, message, url = '/care/my-appointments' }) {
  if (!userId) return
  try {
    await supabase.functions.invoke('send-push-notification', {
      body: { userId, title, message, url }
    })
  } catch {
    // Non-blocking best-effort patient notification
  }
}

const extractInvokeError = async (err, data, fallback) => {
  if (data?.error) return data.error
  try {
    if (err?.context && typeof err.context.json === 'function') {
      const parsed = await err.context.json()
      if (parsed?.error) return parsed.error
    }
  } catch {}
  return err?.message || fallback
}

export const useDoctorStore = create((set, get) => ({
  doctor: null,
  isDoctorLoaded: false,
  isLoading: false,
  isSavingProfile: false,

  // Appointments Queue
  appointments: [],
  selectedDate: getTodayISTDate(),
  activeFilter: 'today', // 'today' | 'upcoming' | 'completed' | 'all'
  isLoadingAppointments: false,

  // Prescriptions created by this doctor
  issuedPrescriptions: [],
  isLoadingPrescriptions: false,

  // Doctor Payout Account & Settlements
  payoutAccount: null,
  payoutHistory: [],
  payoutRequests: [],
  isLoadingPayouts: false,
  platformCommissionPct: 5,
  minPayoutThreshold: 500,
  payoutHoldHours: 0,
  requireVerifiedAccount: false,

  // Clinic Reception Desk (Call / WhatsApp) Paid Subscription
  receptionConfig: normalizeReceptionConfig(null),
  subscriptionHistory: [],
  monthlyBookingCount: 0,
  doctorAnalytics: { profile_views: 0, call_clicks: 0, whatsapp_clicks: 0, directions_clicks: 0 },
  isLoadingSubscriptions: false,

  
  // 1. DOCTOR PROFILE & REGISTRATION
  

  fetchDoctorProfile: async () => {
    set({ isLoading: true })
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        set({ doctor: null, isDoctorLoaded: true, isLoading: false })
        return null
      }

      // 1. Fetch by user_id
      let { data } = await supabase
        .from('care_doctors')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()

      // 2. Securely claim admin-created profile via RPC (fallback to phone/email match)
      if (!data) {
        const { data: claimed, error: claimErr } = await supabase.rpc('claim_my_doctor_profile')
        if (!claimErr && claimed?.id) {
          data = claimed
        } else if (user.phone || user.email) {
          const query = supabase.from('care_doctors').select('*')
          if (user.phone) query.eq('phone', user.phone)
          else if (user.email) query.eq('email', user.email)

          const fallbackRes = await query.maybeSingle()
          if (fallbackRes.data) {
            data = fallbackRes.data
            await supabase.from('care_doctors').update({ user_id: user.id }).eq('id', data.id)
          }
        }
      }

      set({ doctor: data, isDoctorLoaded: true })
      return data
    } catch (err) {
      console.error('[DoctorStore] Profile fetch error:', err)
      set({ doctor: null, isDoctorLoaded: true })
      return null
    } finally {
      set({ isLoading: false })
    }
  },

  onboardDoctor: async (payload) => {
    set({ isLoading: true })
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const doctorData = {
        ...payload,
        council_state: payload.council_state || 'Bihar',
        user_id: user?.id || null,
        is_verified: false, // verified by Admin against NMC IMR / State Medical Council
        is_online: true,
        created_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from('care_doctors')
        .insert([doctorData])
        .select()
        .single()

      if (error) throw error

      set({ doctor: data })
      toast.success('Doctor Profile Registered Successfully!')
      return data
    } catch (err) {
      console.error('[DoctorStore] Onboarding error:', err)
      toast.error('Registration failed: ' + (err.message || 'Error'))
      return null
    } finally {
      set({ isLoading: false })
    }
  },

  updateDoctorProfile: async (updatedFields) => {
    const { doctor } = get()
    if (!doctor) return false

    set({ isSavingProfile: true })
    try {
      const { data, error } = await supabase
        .from('care_doctors')
        .update({ ...updatedFields, updated_at: new Date().toISOString() })
        .eq('id', doctor.id)
        .select()
        .single()

      if (error) throw error

      set({ doctor: data })
      toast.success('Clinical Profile & Schedule updated!')
      return true
    } catch (err) {
      console.error('[DoctorStore] Update error:', err)
      toast.error('Failed to update profile: ' + (err.message || 'Error'))
      return false
    } finally {
      set({ isSavingProfile: false })
    }
  },

  // Toggle online teleconsultation availability
  toggleDutyStatus: async () => {
    const { doctor } = get()
    if (!doctor) return
    const newStatus = !doctor.is_online

    try {
      await supabase
        .from('care_doctors')
        .update({ is_online: newStatus })
        .eq('id', doctor.id)

      set({ doctor: { ...doctor, is_online: newStatus } })
      toast.success(newStatus ? '🟢 You are now Online for Consultations' : '⚪ Duty status set to Offline')
    } catch (err) {
      toast.error('Failed to update status')
    }
  },

  // =============================================
  // 2. APPOINTMENTS & REAL-TIME QUEUE
  // =============================================

  fetchAppointments: async () => {
    const { doctor, selectedDate } = get()
    if (!doctor) return []

    set({ isLoadingAppointments: true })
    try {
      const { data, error } = await supabase
        .from('care_appointments')
        .select('*, care_prescriptions(*)')
        .eq('doctor_id', doctor.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      set({ appointments: data || [] })
      return data || []
    } catch (err) {
      console.error('[DoctorStore] Appointments fetch error:', err)
      return []
    } finally {
      set({ isLoadingAppointments: false })
    }
  },

  updateAppointmentStatus: async (appointmentId, newStatus) => {
    const targetApt = get().appointments.find((a) => a.id === appointmentId)
    const { doctor } = get()
    try {
      const { error } = await supabase
        .from('care_appointments')
        .update({ status: newStatus })
        .eq('id', appointmentId)

      if (error) throw error

      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.id === appointmentId ? { ...a, status: newStatus } : a
        )
      }))

      if (newStatus === 'in_consultation' && targetApt?.patient_user_id) {
        const isTele = targetApt.consultation_type === 'teleconsult' || targetApt.consultation_mode === 'teleconsult'
        notifyPatientPush({
          userId: targetApt.patient_user_id,
          title: isTele ? 'Video Consultation Ready' : `Token #${targetApt.token_number} Called`,
          message: isTele
            ? `${doctor?.full_name || 'Your doctor'} has started the video consultation room. Tap to join now.`
            : `${doctor?.full_name || 'Your doctor'} is ready for your OPD checkup (Token #${targetApt.token_number}).`,
          url: isTele ? `/care/room/${appointmentId}` : '/care/my-appointments'
        })
      }

      toast.success(`Patient marked as ${newStatus.replace('_', ' ')}`)
      return true
    } catch (err) {
      toast.error('Failed to update appointment status')
      return false
    }
  },

  saveClinicalNotes: async (appointmentId, notes) => {
    if (!appointmentId) return false
    try {
      const { error: rpcErr } = await supabase.rpc('save_care_appointment_clinical_notes', {
        p_appointment_id: appointmentId,
        p_notes: notes
      })
      if (rpcErr) {
        const errText = String(rpcErr.message || rpcErr.code || '')
        const isMissing = rpcErr.code === 'PGRST202' || rpcErr.code === '42883' || /Could not find the function/i.test(errText)
        if (!isMissing) throw rpcErr
        const { error } = await supabase
          .from('care_appointments')
          .update({ doctor_notes: notes })
          .eq('id', appointmentId)
        if (error) throw error
      }
      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.id === appointmentId ? { ...a, doctor_notes: notes } : a
        )
      }))
      return true
    } catch (err) {
      console.error('[DoctorStore] Save clinical notes error:', err)
      toast.error('Failed to save clinical notes')
      return false
    }
  },

  saveCallTelemetry: async (appointmentId, callStatus, durationSec = null) => {
    if (!appointmentId) return false
    try {
      await supabase.rpc('update_care_call_telemetry', {
        p_appointment_id: appointmentId,
        p_call_status: callStatus,
        p_duration_sec: durationSec != null ? Math.max(0, Math.round(durationSec)) : null
      })
      return true
    } catch {
      return false
    }
  },

  // 3. CLINICAL DIGITAL PRESCRIPTIONS (Rx)

  createPrescription: async (appointment, rxData, existingPrescriptionId = null) => {
    const { doctor } = get()
    if (!doctor || !appointment) return null

    try {
      let newRx = null
      const { data: rpcData, error: rpcErr } = await supabase.rpc('issue_care_prescription', {
        p_appointment_id: appointment.id,
        p_diagnosis: rxData.diagnosis || 'General Clinical Observation',
        p_medicines: rxData.medicines || [],
        p_general_advice: rxData.general_advice || 'Plenty of fluids & rest',
        p_follow_up_date: rxData.follow_up_date || null,
        p_vitals: rxData.vitals || null,
        p_investigations: Array.isArray(rxData.investigations) ? rxData.investigations : [],
        p_prescription_id: existingPrescriptionId || null
      })

      if (!rpcErr && rpcData) {
        newRx = rpcData
      } else {
        const errText = String(rpcErr?.message || rpcErr?.code || '')
        const isMissing = rpcErr?.code === 'PGRST202' || rpcErr?.code === '42883' || /Could not find the function/i.test(errText)
        if (!isMissing && rpcErr) throw rpcErr

        if (existingPrescriptionId) {
          const { data: updRx, error: updErr } = await supabase
            .from('care_prescriptions')
            .update({
              diagnosis: rxData.diagnosis || 'General Clinical Observation',
              medicines: rxData.medicines || [],
              general_advice: rxData.general_advice || 'Plenty of fluids & rest',
              follow_up_date: rxData.follow_up_date || null,
              vitals: rxData.vitals || null,
              investigations: Array.isArray(rxData.investigations) ? rxData.investigations : [],
              doctor_signature_url: doctor.signature_url || null,
              updated_at: new Date().toISOString()
            })
            .eq('id', existingPrescriptionId)
            .select()
            .single()
          if (updErr) throw updErr
          newRx = updRx
        } else {
          const payload = {
            appointment_id: appointment.id,
            doctor_id: doctor.id,
            patient_name: appointment.patient_name,
            diagnosis: rxData.diagnosis || 'General Clinical Observation',
            medicines: rxData.medicines || [],
            general_advice: rxData.general_advice || 'Plenty of fluids & rest',
            follow_up_date: rxData.follow_up_date || null,
            vitals: rxData.vitals || null,
            investigations: Array.isArray(rxData.investigations) ? rxData.investigations : [],
            doctor_signature_url: doctor.signature_url || null,
            created_at: new Date().toISOString()
          }
          const { data: insRx, error: rxError } = await supabase
            .from('care_prescriptions')
            .insert([payload])
            .select()
            .single()
          if (rxError) throw rxError
          newRx = insRx

          await supabase
            .from('care_appointments')
            .update({ prescription_id: newRx.id, status: 'completed' })
            .eq('id', appointment.id)

          if (appointment.status !== 'completed') {
            await supabase
              .from('care_doctors')
              .update({ total_patients_consulted: (doctor.total_patients_consulted || 0) + 1 })
              .eq('id', doctor.id)
          }
        }
      }

      const wasCompleted = appointment.status === 'completed'
      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.id === appointment.id
            ? {
                ...a,
                status: 'completed',
                prescription_id: newRx.id,
                care_prescriptions: existingPrescriptionId
                  ? (a.care_prescriptions || []).map((p) => (p.id === newRx.id ? newRx : p))
                  : [newRx, ...(a.care_prescriptions || [])]
              }
            : a
        ),
        doctor:
          !existingPrescriptionId && !wasCompleted
            ? { ...doctor, total_patients_consulted: (doctor.total_patients_consulted || 0) + 1 }
            : doctor
      }))

      if (!existingPrescriptionId && appointment.patient_user_id) {
        notifyPatientPush({
          userId: appointment.patient_user_id,
          title: 'Digital Prescription (Rx) Issued',
          message: `${doctor.full_name || 'Your doctor'} has signed your digital prescription. View & order medicines now.`,
          url: '/care/my-appointments'
        })
      }

      toast.success(existingPrescriptionId ? 'Prescription updated!' : 'Digital Prescription (Rx) generated & sent to patient!')
      return newRx
    } catch (err) {
      console.error('[DoctorStore] Create Rx error:', err)
      toast.error('Failed to generate prescription: ' + (err.message || 'Error'))
      return null
    }
  },

  fetchIssuedPrescriptions: async () => {
    const { doctor } = get()
    if (!doctor) return []

    set({ isLoadingPrescriptions: true })
    try {
      const { data, error } = await supabase
        .from('care_prescriptions')
        .select('*, care_appointments(*)')
        .eq('doctor_id', doctor.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      set({ issuedPrescriptions: data || [] })
      return data || []
    } catch (err) {
      console.error('[DoctorStore] Prescriptions fetch error:', err)
      return []
    } finally {
      set({ isLoadingPrescriptions: false })
    }
  },

  // 4. PAYOUT ACCOUNT & SETTLEMENTS LEDGER

  fetchPayoutData: async () => {
    const { doctor } = get()
    if (!doctor) return
    set({ isLoadingPayouts: true })
    try {
      const [accountRes, historyRes, requestsRes, settingsRes] = await Promise.all([
        supabase
          .from('care_doctor_payout_accounts')
          .select('*')
          .eq('doctor_id', doctor.id)
          .maybeSingle(),
        supabase
          .from('care_doctor_payouts')
          .select('*')
          .eq('doctor_id', doctor.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('care_doctor_payout_requests')
          .select('*')
          .eq('doctor_id', doctor.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('app_settings')
          .select('key, value')
          .in('key', ['care_payment_config', 'platform_config'])
      ])

      const carePayCfg = settingsRes.data?.find((s) => s.key === 'care_payment_config')?.value || {}
      const platformCfg = settingsRes.data?.find((s) => s.key === 'platform_config')?.value || {}
      const normalizedRec = normalizeReceptionConfig(carePayCfg)
      const docHasPro = hasActiveReceptionSubscription(doctor)
      const effectiveCommission = Number(
        doctor.commission_pct ??
        (docHasPro && normalizedRec.features.pro_reduced_commission_enabled
          ? normalizedRec.features.pro_commission_pct
          : (carePayCfg.care_commission_pct ?? platformCfg.care_commission_pct ?? platformCfg.global_commission_pct ?? 5))
      )
      const threshold = Number(carePayCfg.min_payout_threshold ?? 500)
      const holdHours = Math.max(0, Number(carePayCfg.payout_hold_hours ?? 0))

      set({
        payoutAccount: accountRes.data || null,
        payoutHistory: historyRes.data || [],
        payoutRequests: requestsRes.data || [],
        platformCommissionPct: effectiveCommission,
        minPayoutThreshold: Number.isFinite(threshold) ? threshold : 500,
        payoutHoldHours: Number.isFinite(holdHours) ? holdHours : 0,
        requireVerifiedAccount: !!carePayCfg.require_verified_payout_account,
        receptionConfig: normalizedRec
      })
    } catch (err) {
      console.error('[DoctorStore] Payout data fetch error:', err)
    } finally {
      set({ isLoadingPayouts: false })
    }
  },

  fetchReceptionSubscriptionData: async () => {
    const { doctor } = get()
    set({ isLoadingSubscriptions: true })
    try {
      const istMonthKey = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 7)
      const [cfgRes, histRes, countRes, analyticsRes] = await Promise.all([
        supabase.from('app_settings').select('value').eq('key', 'care_payment_config').maybeSingle(),
        doctor?.id
          ? supabase
              .from('care_doctor_subscriptions')
              .select('*')
              .eq('doctor_id', doctor.id)
              .order('created_at', { ascending: false })
              .limit(15)
          : Promise.resolve({ data: [] }),
        doctor?.id
          ? supabase.rpc('get_doctor_monthly_booking_count', { p_doctor_id: doctor.id })
          : Promise.resolve({ data: 0 }),
        doctor?.id
          ? supabase
              .from('care_doctor_analytics')
              .select('*')
              .eq('doctor_id', doctor.id)
              .eq('month_key', istMonthKey)
              .maybeSingle()
          : Promise.resolve({ data: null })
      ])
      set({
        receptionConfig: normalizeReceptionConfig(cfgRes?.data?.value),
        subscriptionHistory: histRes?.data || [],
        monthlyBookingCount: Number(countRes?.data || 0),
        doctorAnalytics: analyticsRes?.data || {
          profile_views: 0,
          call_clicks: 0,
          whatsapp_clicks: 0,
          directions_clicks: 0
        }
      })
    } catch (err) {
      console.warn('[DoctorStore] Subscription fetch warning:', err)
    } finally {
      set({ isLoadingSubscriptions: false })
    }
  },

  toggleShowReceptionContact: async (nextVisible) => {
    const { doctor } = get()
    if (!doctor) return false
    try {
      const { data, error } = await supabase
        .from('care_doctors')
        .update({ show_reception_contact: Boolean(nextVisible), updated_at: new Date().toISOString() })
        .eq('id', doctor.id)
        .select('*')
        .single()
      if (error) throw error
      set({ doctor: data })
      toast.success(
        data.show_reception_contact
          ? 'Call Clinic & WhatsApp are now visible on your public profile!'
          : 'Direct reception phone/WhatsApp hidden from public profile'
      )
      return true
    } catch (err) {
      console.error('[DoctorStore] Toggle reception visibility error:', err)
      toast.error(err.message || 'Could not update reception contact visibility')
      return false
    }
  },

  subscribeReceptionDesk: async (planId) => {
    const { doctor } = get()
    if (!doctor) return false

    try {
      const { data: orderData, error: orderErr } = await supabase.functions.invoke('care-payment', {
        body: {
          action: 'create_doctor_subscription_order',
          planId
        }
      })

      if (orderErr || !orderData?.success) {
        const errMsg = await extractInvokeError(orderErr, orderData, 'Could not start subscription checkout')
        throw new Error(errMsg)
      }

      if (orderData.gateway === 'cashfree') {
        await loadPaymentScript('https://sdk.cashfree.com/js/v3/cashfree.js', 'Cashfree')
        const cashfree = window.Cashfree({ mode: orderData.cf_mode || 'sandbox' })
        const cfResult = await cashfree.checkout({
          paymentSessionId: orderData.payment_session_id,
          redirectTarget: '_modal'
        })
        if (cfResult?.error || !cfResult?.paymentDetails) {
          toast.error('Payment cancelled')
          return false
        }

        const { data: vData, error: vErr } = await supabase.functions.invoke('care-payment', {
          body: {
            action: 'verify_doctor_subscription_payment',
            subscriptionId: orderData.subscriptionId,
            gateway: 'cashfree',
            cfOrderId: orderData.cf_order_id
          }
        })
        if (vErr || !vData?.verified) {
          const errMsg = await extractInvokeError(vErr, vData, 'Payment verification failed')
          throw new Error(errMsg)
        }

        set((state) => ({
          doctor: vData.doctor || state.doctor,
          subscriptionHistory: vData.subscription
            ? [vData.subscription, ...state.subscriptionHistory.filter((s) => s.id !== vData.subscription.id)]
            : state.subscriptionHistory
        }))
        toast.success('OzoSarthi Clinic Pro activated! In-Clinic OPD & Pro features are now live.')
        return true
      }

      if (orderData.gateway === 'razorpay') {
        await loadPaymentScript('https://checkout.razorpay.com/v1/checkout.js', 'Razorpay')
        return await new Promise((resolve) => {
          const rzp = new window.Razorpay({
            key: orderData.key_id,
            amount: Math.round(Number(orderData.amount) * 100),
            currency: 'INR',
            name: 'OzoSarthi Partner Billing',
            description: `${orderData.plan?.name || 'Reception Desk'} (${orderData.plan?.duration_days || 30} Days)`,
            order_id: orderData.razorpay_order_id,
            prefill: {
              name: doctor.full_name || '',
              contact: doctor.phone || '',
              email: doctor.email || ''
            },
            theme: { color: '#059669' },
            handler: async (resp) => {
              try {
                const { data: vData, error: vErr } = await supabase.functions.invoke('care-payment', {
                  body: {
                    action: 'verify_doctor_subscription_payment',
                    subscriptionId: orderData.subscriptionId,
                    gateway: 'razorpay',
                    razorpayOrderId: resp.razorpay_order_id,
                    razorpayPaymentId: resp.razorpay_payment_id,
                    razorpaySignature: resp.razorpay_signature
                  }
                })
                if (vErr || !vData?.verified) {
                  const errMsg = await extractInvokeError(vErr, vData, 'Subscription verification failed')
                  toast.error(errMsg)
                  resolve(false)
                  return
                }
                set((state) => ({
                  doctor: vData.doctor || state.doctor,
                  subscriptionHistory: vData.subscription
                    ? [vData.subscription, ...state.subscriptionHistory.filter((s) => s.id !== vData.subscription.id)]
                    : state.subscriptionHistory
                }))
                toast.success('OzoSarthi Clinic Pro activated! In-Clinic OPD & Pro features are now live.')
                resolve(true)
              } catch (err) {
                toast.error(err.message || 'Verification failed')
                resolve(false)
              }
            },
            modal: {
              ondismiss: () => {
                toast('Payment cancelled')
                resolve(false)
              }
            }
          })
          rzp.open()
        })
      }

      throw new Error('Unsupported payment gateway')
    } catch (err) {
      console.error('[DoctorStore] Subscription error:', err)
      toast.error(err.message || 'Failed to subscribe')
      return false
    }
  },

  verifyCashfreeSubscriptionRedirect: async (subscriptionId, cfOrderId) => {
    if (!subscriptionId && !cfOrderId) return false
    try {
      const { data: vData, error: vErr } = await supabase.functions.invoke('care-payment', {
        body: {
          action: 'verify_doctor_subscription_payment',
          subscriptionId: subscriptionId || undefined,
          gateway: 'cashfree',
          cfOrderId: cfOrderId || undefined
        }
      })
      if (vErr || !vData?.verified) {
        throw new Error(vErr?.message || vData?.error || 'Could not verify Cashfree subscription')
      }
      set((state) => ({
        doctor: vData.doctor || state.doctor,
        subscriptionHistory: vData.subscription
          ? [vData.subscription, ...state.subscriptionHistory.filter((s) => s.id !== vData.subscription.id)]
          : state.subscriptionHistory
      }))
      toast.success('Reception Desk subscription verified & activated!')
      return true
    } catch (err) {
      console.error('[DoctorStore] Cashfree redirect verify error:', err)
      toast.error(err.message || 'Subscription redirect verification failed')
      return false
    }
  },

  savePayoutAccount: async (accountFields) => {
    const { doctor } = get()
    if (!doctor) return false
    try {
      const { data: { user } } = await supabase.auth.getUser()
      const payload = {
        doctor_id: doctor.id,
        user_id: user?.id || doctor.user_id || null,
        preferred_method: accountFields.preferred_method || 'upi',
        account_holder_name: accountFields.account_holder_name?.trim() || null,
        upi_id: accountFields.upi_id?.trim() || null,
        bank_name: accountFields.bank_name?.trim() || null,
        account_number: accountFields.account_number?.trim() || null,
        ifsc_code: accountFields.ifsc_code?.trim()?.toUpperCase() || null,
        updated_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from('care_doctor_payout_accounts')
        .upsert(payload, { onConflict: 'doctor_id' })
        .select()
        .single()

      if (error) throw error
      set({ payoutAccount: data })
      toast.success('Payout bank / UPI details saved securely!')
      return true
    } catch (err) {
      console.error('[DoctorStore] Save payout account error:', err)
      toast.error('Failed to save payout account: ' + (err.message || 'Error'))
      return false
    }
  },

  requestDoctorPayout: async (note = '') => {
    try {
      const { error } = await supabase.rpc('request_doctor_payout', {
        p_doctor_note: note?.trim() || null
      })
      if (error) throw error
      toast.success('Payout request sent to OzoSarthi Admin!')
      await get().fetchPayoutData()
      return true
    } catch (err) {
      console.error('[DoctorStore] Request payout error:', err)
      toast.error(err.message || 'Failed to submit payout request')
      return false
    }
  },

  markClinicFeeCollected: async (appointmentId) => {
    try {
      const { error } = await supabase.rpc('mark_clinic_fee_collected', {
        p_appointment_id: appointmentId
      })
      if (error) throw error

      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.id === appointmentId
            ? { ...a, payment_status: 'collected_at_clinic', paid_at: new Date().toISOString() }
            : a
        )
      }))
      toast.success('Marked as collected at clinic!')
      return true
    } catch (err) {
      console.error('[DoctorStore] Mark clinic fee collected error:', err)
      toast.error(err.message || 'Failed to mark fee collected')
      return false
    }
  }
}))
