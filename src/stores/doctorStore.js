import { create } from 'zustand'
import { supabase } from '../lib/supabase'
import toast from 'react-hot-toast'

export const useDoctorStore = create((set, get) => ({
  doctor: null,
  isDoctorLoaded: false,
  isLoading: false,

  // Appointments Queue
  appointments: [],
  selectedDate: new Date().toISOString().split('T')[0],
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
      let { data, error } = await supabase
        .from('care_doctors')
        .select('*')
        .eq('user_id', user.id)
        .maybeSingle()

      // 2. Fallback check by phone/email if not matched by user_id
      if (!data && (user.phone || user.email)) {
        const query = supabase.from('care_doctors').select('*')
        if (user.phone) query.eq('phone', user.phone)
        else if (user.email) query.eq('email', user.email)
        
        const fallbackRes = await query.maybeSingle()
        if (fallbackRes.data) {
          data = fallbackRes.data
          // Link user_id
          await supabase.from('care_doctors').update({ user_id: user.id }).eq('id', data.id)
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

    set({ isLoading: true })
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
      toast.error('Failed to update profile')
      return false
    } finally {
      set({ isLoading: false })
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

      toast.success(`Patient marked as ${newStatus.replace('_', ' ')}`)
      return true
    } catch (err) {
      toast.error('Failed to update appointment status')
      return false
    }
  },

  // 3. CLINICAL DIGITAL PRESCRIPTIONS (Rx)

  createPrescription: async (appointment, rxData) => {
    const { doctor } = get()
    if (!doctor || !appointment) return null

    try {
      const payload = {
        appointment_id: appointment.id,
        doctor_id: doctor.id,
        patient_name: appointment.patient_name,
        diagnosis: rxData.diagnosis || 'General Clinical Observation',
        medicines: rxData.medicines || [],
        general_advice: rxData.general_advice || 'Plenty of fluids & rest',
        follow_up_date: rxData.follow_up_date || null,
        created_at: new Date().toISOString()
      }

      // 1. Insert Rx
      const { data: newRx, error: rxError } = await supabase
        .from('care_prescriptions')
        .insert([payload])
        .select()
        .single()

      if (rxError) throw rxError

      // 2. Link prescription_id and mark appointment as completed
      await supabase
        .from('care_appointments')
        .update({
          prescription_id: newRx.id,
          status: 'completed'
        })
        .eq('id', appointment.id)

      // 3. Increment doctor's total_patients_consulted
      await supabase
        .from('care_doctors')
        .update({
          total_patients_consulted: (doctor.total_patients_consulted || 0) + 1
        })
        .eq('id', doctor.id)

      // Update state
      set((state) => ({
        appointments: state.appointments.map((a) =>
          a.id === appointment.id
            ? { ...a, status: 'completed', prescription_id: newRx.id }
            : a
        ),
        doctor: {
          ...doctor,
          total_patients_consulted: (doctor.total_patients_consulted || 0) + 1
        }
      }))

      toast.success('Digital Prescription (Rx) generated & sent to patient!')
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
      const effectiveCommission = Number(
        doctor.commission_pct ?? carePayCfg.care_commission_pct ?? platformCfg.care_commission_pct ?? platformCfg.global_commission_pct ?? 5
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
        requireVerifiedAccount: !!carePayCfg.require_verified_payout_account
      })
    } catch (err) {
      console.error('[DoctorStore] Payout data fetch error:', err)
    } finally {
      set({ isLoadingPayouts: false })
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
      toast.success('Payout request sent to OzoCare Admin!')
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
