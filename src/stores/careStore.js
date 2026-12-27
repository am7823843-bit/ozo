import { create } from 'zustand'
import { supabase } from '../lib/supabase'
import { uploadCareAssetWithOverflow } from '../utils/careVault'
import { DEFAULT_CLINIC_PRO_FEATURES, normalizeReceptionConfig } from '../utils/receptionSubscription'
import toast from 'react-hot-toast'
import { CARE_SPECIALTIES } from '../utils/careIcons'

// Default fallback theme: Clinical Emerald & Trust Cyan
const DEFAULT_CARE_THEME = {
  theme_id: 'clinical_emerald',
  name: 'Clinical Emerald & Trust Cyan (Default)',
  primary: '#059669',
  primary_hover: '#047857',
  primary_glow: 'rgba(5, 150, 105, 0.35)',
  secondary: '#06b6d4',
  accent: '#14b8a6',
  badge_bg: 'rgba(5, 150, 105, 0.12)',
  badge_text: '#10b981',
  header_gradient: 'from-emerald-500/15 via-teal-500/10 to-cyan-500/15'
}

export const useCareStore = create((set, get) => ({
  // Theme Engine
  themeConfig: (() => {
    try {
      const cached = localStorage.getItem('ozo_care_theme')
      return cached ? JSON.parse(cached) : DEFAULT_CARE_THEME
    } catch {
      return DEFAULT_CARE_THEME
    }
  })(),
  isThemeLoading: false,

  // Doctors & Specialties
  doctors: [],
  selectedSpecialty: 'all',
  searchQuery: '',
  isLoadingDoctors: false,
  clinicProFeatures: DEFAULT_CLINIC_PRO_FEATURES,

  // Appointments
  myAppointments: [],
  lastSearchedPhone: '',
  isLoadingAppointments: false,

  // Prescriptions Vault
  myPrescriptions: [],
  isLoadingPrescriptions: false,

  // Pharmacies & Medicine Orders
  pharmacies: [],
  myMedicineOrders: [],
  isLoadingPharmacies: false,
  isLoadingMedicineOrders: false,

  // =============================================
  // 1. THEME ENGINE & DYNAMIC CSS VARIABLES
  // =============================================

  // Injects CSS Variables onto document.documentElement
  applyThemeVariables: (theme) => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    const t = theme || get().themeConfig || DEFAULT_CARE_THEME

    root.style.setProperty('--care-primary', t.primary || '#059669')
    root.style.setProperty('--care-primary-hover', t.primary_hover || '#047857')
    root.style.setProperty('--care-primary-glow', t.primary_glow || 'rgba(5, 150, 105, 0.35)')
    root.style.setProperty('--care-secondary', t.secondary || '#06b6d4')
    root.style.setProperty('--care-accent', t.accent || '#14b8a6')
    root.style.setProperty('--care-badge-bg', t.badge_bg || 'rgba(5, 150, 105, 0.12)')
    root.style.setProperty('--care-badge-text', t.badge_text || '#10b981')
  },

  // Fetch theme configuration from Supabase app_settings
  fetchThemeConfig: async () => {
    set({ isThemeLoading: true })
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'care_theme_config')
        .single()

      if (!error && data?.value) {
        const theme = data.value
        set({ themeConfig: theme })
        localStorage.setItem('ozo_care_theme', JSON.stringify(theme))
        get().applyThemeVariables(theme)
        return theme
      }
    } catch (err) {
      console.warn('[OzoSarthi] Failed to fetch theme from DB, using cache/default:', err)
    } finally {
      set({ isThemeLoading: false })
      get().applyThemeVariables(get().themeConfig)
    }
  },

  // Update theme configuration (Admin function, saves to DB & local cache)
  updateThemeConfig: async (newThemeConfig) => {
    try {
      const { error } = await supabase
        .from('app_settings')
        .upsert({
          key: 'care_theme_config',
          value: newThemeConfig,
          description: 'Dynamic Theme & Color configuration for OzoSarthi vertical',
          updated_at: new Date().toISOString()
        })

      if (error) throw error

      set({ themeConfig: newThemeConfig })
      localStorage.setItem('ozo_care_theme', JSON.stringify(newThemeConfig))
      get().applyThemeVariables(newThemeConfig)
      toast.success('OzoSarthi theme updated & applied globally!')
      return true
    } catch (err) {
      console.error('[OzoSarthi] Update theme error:', err)
      toast.error('Failed to save theme: ' + (err.message || 'Error'))
      return false
    }
  },

 
  // 2. DOCTOR DISCOVERY & SEARCH
  

  fetchDoctors: async (specialtySlug = null, search = '') => {
    set({ isLoadingDoctors: true })
    try {
      const cfgRes = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'care_payment_config')
        .maybeSingle()

      const proFeat = normalizeReceptionConfig(cfgRes?.data?.value).features

      let query = supabase
        .from('care_doctors_public')
        .select('*')
        .eq('is_verified', true)

      if (proFeat.pro_priority_listing_enabled !== false) {
        query = query.order('is_reception_pro', { ascending: false })
      }
      query = query.order('rating', { ascending: false })

      if (specialtySlug && specialtySlug !== 'all') {
        const spec = CARE_SPECIALTIES.find(s => s.slug === specialtySlug || (s.aliases && s.aliases.includes(specialtySlug)))
        const baseSlugs = spec?.aliases || [specialtySlug]
        const slugs = Array.from(new Set([
          specialtySlug,
          ...baseSlugs,
          ...baseSlugs.map(s => s.toLowerCase()),
          ...baseSlugs.map(s => s.replace(/-/g, '_')),
          ...baseSlugs.map(s => s.replace(/_/g, '-'))
        ]))
        if (slugs.length === 1) {
          query = query.eq('specialty_slug', slugs[0])
        } else {
          query = query.in('specialty_slug', slugs)
        }
      }

      if (search && search.trim()) {
        const q = search.trim()
        query = query.or(`full_name.ilike.%${q}%,clinic_name.ilike.%${q}%,qualification.ilike.%${q}%,specialty_slug.ilike.%${q}%`)
      }

      const { data, error } = await query

      if (error) throw error
      set({ doctors: data || [], clinicProFeatures: proFeat })
      return data || []
    } catch (err) {
      console.error('[OzoSarthi] Error fetching doctors:', err)
      toast.error('Failed to load doctors')
      return []
    } finally {
      set({ isLoadingDoctors: false })
    }
  },

  setSelectedSpecialty: (slug) => {
    set({ selectedSpecialty: slug })
    get().fetchDoctors(slug, get().searchQuery)
  },

  setSearchQuery: (query) => {
    set({ searchQuery: query })
    get().fetchDoctors(get().selectedSpecialty, query)
  },

  getDoctorById: async (id) => {
    try {
      const { data, error } = await supabase
        .from('care_doctors_public')
        .select('*')
        .eq('id', id)
        .single()

      if (error) throw error
      return data
    } catch (err) {
      console.error('[OzoSarthi] Error fetching doctor detail:', err)
      return null
    }
  },

  // Doctor Reviews
  fetchDoctorReviews: async (doctorId) => {
    if (!doctorId) return []
    try {
      const { data, error } = await supabase
        .from('care_doctor_reviews')
        .select('*')
        .eq('doctor_id', doctorId)
        .order('created_at', { ascending: false })

      if (error) throw error
      return data || []
    } catch (err) {
      console.warn('[OzoSarthi] Error fetching doctor reviews:', err)
      return []
    }
  },

  submitDoctorReview: async (reviewPayload) => {
    try {
      const { data, error } = await supabase
        .from('care_doctor_reviews')
        .insert([reviewPayload])
        .select()
        .single()

      if (error) throw error
      return { success: true, data }
    } catch (err) {
      console.error('[OzoSarthi] Error submitting review:', err)
      return { success: false, error: err.message || 'Failed to submit review' }
    }
  },

  markReviewHelpful: async (reviewId) => {
    if (!reviewId) return
    try {
      const { error } = await supabase.rpc('increment_review_helpful', { rev_id: reviewId })
      if (error) {
        // Fallback direct increment if RPC is not defined
        const { data: current } = await supabase
          .from('care_doctor_reviews')
          .select('helpful_count')
          .eq('id', reviewId)
          .single()
        if (current) {
          await supabase
            .from('care_doctor_reviews')
            .update({ helpful_count: (current.helpful_count || 0) + 1 })
            .eq('id', reviewId)
        }
      }
    } catch (err) {
      console.warn('[OzoSarthi] Error marking review helpful:', err)
    }
  },

  // =============================================
  // 3. APPOINTMENTS & PATIENT BOOKINGS
  // =============================================

  fetchSessionQueueStats: async (doctorId, date) => {
    if (!doctorId || !date) {
      return { morningBooked: 0, eveningBooked: 0, nextTokenNumber: 1, bookedSlots: [] }
    }
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_care_session_queue_stats', {
        p_doctor_id: doctorId,
        p_date: date
      })

      if (!rpcErr && rpcData) {
        return {
          morningBooked: Number(rpcData.morningBooked || 0),
          eveningBooked: Number(rpcData.eveningBooked || 0),
          videoMorningBooked: Number(rpcData.videoMorningBooked || 0),
          videoEveningBooked: Number(rpcData.videoEveningBooked || 0),
          nextTokenNumber: Number(rpcData.nextTokenNumber || 1),
          bookedSlots: Array.isArray(rpcData.bookedSlots) ? rpcData.bookedSlots : []
        }
      }

      // Fallback until migration is applied
      const { data, error } = await supabase
        .from('care_appointments')
        .select('time_slot, slot_time, token_number, status, payment_status, created_at')
        .eq('doctor_id', doctorId)
        .eq('appointment_date', date)
        .in('status', ['booked', 'in_consultation', 'completed'])

      if (error) throw error
      const fifteenMinsAgo = Date.now() - 15 * 60 * 1000
      const activeRows = (data || []).filter((item) => {
        if (item.payment_status === 'pending' && item.created_at) {
          return new Date(item.created_at).getTime() > fifteenMinsAgo
        }
        return true
      })

      let morningBooked = 0
      let eveningBooked = 0
      let maxToken = 0
      const bookedSlots = []

      activeRows.forEach((item) => {
        const slot = item.time_slot || item.slot_time || ''
        if (slot) bookedSlots.push(slot)
        if (/evening/i.test(slot)) eveningBooked += 1
        else morningBooked += 1
        if (Number(item.token_number) > maxToken) maxToken = Number(item.token_number)
      })

      return {
        morningBooked,
        eveningBooked,
        nextTokenNumber: maxToken + 1,
        bookedSlots
      }
    } catch (err) {
      console.warn('[OzoSarthi] Error fetching session queue stats:', err)
      return { morningBooked: 0, eveningBooked: 0, nextTokenNumber: 1, bookedSlots: [] }
    }
  },

  fetchBookedSlots: async (doctorId, date) => {
    if (!doctorId || !date) return []
    const stats = await get().fetchSessionQueueStats(doctorId, date)
    return stats.bookedSlots || []
  },

  fetchCarePaymentConfig: async () => {
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('key, value')
        .in('key', ['care_payment_config', 'platform_config'])

      const carePaymentCfg = data?.find((r) => r.key === 'care_payment_config')?.value || {}
      const platformCfg = data?.find((r) => r.key === 'platform_config')?.value || {}
      const proFeat = normalizeReceptionConfig(carePaymentCfg).features
      set({ clinicProFeatures: proFeat })
      const onlineEnabled = !!carePaymentCfg.online_payment_enabled
      return {
        online_payment_enabled: onlineEnabled,
        cashfree_enabled: onlineEnabled && !!carePaymentCfg.cashfree_enabled,
        razorpay_enabled: onlineEnabled && !!carePaymentCfg.razorpay_enabled,
        pay_at_clinic_enabled: carePaymentCfg.pay_at_clinic_enabled !== false,
        teleconsult_prepaid_only: carePaymentCfg.teleconsult_prepaid_only !== false,
        commission_pct: Number(carePaymentCfg.care_commission_pct ?? platformCfg.care_commission_pct ?? platformCfg.global_commission_pct ?? 5),
        clinic_pro_features: proFeat
      }
    } catch (err) {
      console.warn('[OzoSarthi] Failed to load care payment config:', err)
      return {
        online_payment_enabled: false,
        cashfree_enabled: false,
        razorpay_enabled: false,
        pay_at_clinic_enabled: true,
        teleconsult_prepaid_only: true,
        commission_pct: 5,
        clinic_pro_features: DEFAULT_CLINIC_PRO_FEATURES
      }
    }
  },

  uploadCareDocument: async (file) => {
    try {
      const cleanName = (file.name || 'document').replace(/[^a-zA-Z0-9.-]/g, '_')
      const ext = cleanName.split('.').pop()
      const filePath = `patient-docs/${Date.now()}-${Math.random().toString(36).substring(2, 8)}.${ext}`
      const contentType = file.type || (ext === 'pdf' ? 'application/pdf' : 'image/jpeg')

      const { publicUrl } = await uploadCareAssetWithOverflow({
        folder: 'patient-docs',
        file,
        filePath,
        contentType
      })

      return {
        name: file.name,
        url: publicUrl,
        file_type: contentType,
        size_bytes: file.size,
        uploaded_at: new Date().toISOString()
      }
    } catch (err) {
      console.error('[OzoSarthi] Error uploading document:', err)
      throw err
    }
  },

  bookAppointment: async (appointmentPayload) => {
    try {
      const appointmentNumber = `CARE-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`
      const tokenNumber = Math.floor(1 + Math.random() * 25)
      const meetingRoomId = `care-room-${appointmentNumber.toLowerCase()}`

      const isOnlineIntent = appointmentPayload.payment_method === 'cashfree' || appointmentPayload.payment_method === 'razorpay'

      const payload = {
        ...appointmentPayload,
        slot_time: appointmentPayload.time_slot || appointmentPayload.slot_time,
        time_slot: appointmentPayload.time_slot || appointmentPayload.slot_time,
        consultation_mode: appointmentPayload.consultation_type || appointmentPayload.consultation_mode || 'clinic_visit',
        consultation_type: appointmentPayload.consultation_type || appointmentPayload.consultation_mode || 'clinic_visit',
        fee_amount: appointmentPayload.consultation_fee || appointmentPayload.fee_amount || 500,
        consultation_fee: appointmentPayload.consultation_fee || appointmentPayload.fee_amount || 500,
        symptoms_description: appointmentPayload.symptoms || appointmentPayload.symptoms_description || 'General Health Consultation',
        symptoms: appointmentPayload.symptoms || appointmentPayload.symptoms_description || 'General Health Consultation',
        payment_method: appointmentPayload.payment_method || 'pay_at_clinic',
        appointment_number: appointmentNumber,
        token_number: tokenNumber,
        meeting_room_id: meetingRoomId,
        call_status: 'pending',
        attachments: appointmentPayload.attachments || [],
        status: 'booked',
        created_at: new Date().toISOString()
      }

      let data = null
      const { data: rpcData, error: rpcErr } = await supabase.rpc('create_care_appointment', {
        p_payload: payload
      })

      if (!rpcErr && rpcData) {
        data = rpcData
      } else {
        const errText = String(rpcErr?.message || rpcErr?.code || '')
        const isMissingRpc = rpcErr?.code === 'PGRST202' || rpcErr?.code === '42883' || /Could not find the function/i.test(errText)
        if (!isMissingRpc && rpcErr) throw rpcErr

        const fallback = await supabase
          .from('care_appointments')
          .insert([payload])
          .select('*, care_doctors(*)')
          .single()
        if (fallback.error) throw fallback.error
        data = fallback.data
      }

      if (!isOnlineIntent) {
        const assignedToken = data?.token_number || tokenNumber
        toast.success(`Queue Token #${assignedToken} confirmed with Dr. ${data.care_doctors?.full_name || 'Specialist'}!`)
      }
      return data
    } catch (err) {
      console.error('[OzoSarthi] Error booking appointment:', err)
      toast.error('Booking failed: ' + (err.message || 'Try again'))
      return null
    }
  },

  fetchMyAppointments: async (patientPhone) => {
    if (!patientPhone) return []
    set({ isLoadingAppointments: true, lastSearchedPhone: patientPhone })
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_care_appointments_by_phone', {
        p_phone: patientPhone
      })

      if (!rpcErr && Array.isArray(rpcData)) {
        set({ myAppointments: rpcData })
        return rpcData
      }

      const { data, error } = await supabase
        .from('care_appointments')
        .select('*, care_doctors(*), care_prescriptions(*)')
        .eq('patient_phone', patientPhone)
        .order('appointment_date', { ascending: false })

      if (error) throw error
      set({ myAppointments: data || [] })
      return data || []
    } catch (err) {
      console.error('[OzoSarthi] Error fetching patient appointments:', err)
      return []
    } finally {
      set({ isLoadingAppointments: false })
    }
  },

  cancelAppointment: async (appointmentId, phoneOverride = null, options = {}) => {
    const { silent = false } = options
    try {
      const { error: rpcErr } = await supabase.rpc('cancel_care_appointment', {
        p_appointment_id: appointmentId,
        p_phone: phoneOverride || get().lastSearchedPhone || null
      })

      if (rpcErr) {
        const errText = String(rpcErr.message || rpcErr.code || '')
        const isMissingRpc = rpcErr.code === 'PGRST202' || rpcErr.code === '42883' || /Could not find the function/i.test(errText)
        if (!isMissingRpc) throw rpcErr

        const { error } = await supabase
          .from('care_appointments')
          .update({ status: 'cancelled' })
          .eq('id', appointmentId)
        if (error) throw error
      }

      set((state) => ({
        myAppointments: state.myAppointments.map((a) =>
          a.id === appointmentId ? { ...a, status: 'cancelled' } : a
        )
      }))
      if (!silent) {
        toast.success('Appointment cancelled')
      }
      return true
    } catch (err) {
      if (!silent) {
        toast.error('Failed to cancel appointment')
      }
      return false
    }
  },

  // =============================================
  // 4. PRESCRIPTIONS VAULT
  // =============================================

  fetchMyPrescriptions: async (patientPhone) => {
    if (!patientPhone) return []
    set({ isLoadingPrescriptions: true })
    try {
      const { data: rpcData, error: rpcErr } = await supabase.rpc('get_care_prescriptions_by_phone', {
        p_phone: patientPhone
      })

      if (!rpcErr && Array.isArray(rpcData)) {
        set({ myPrescriptions: rpcData })
        return rpcData
      }

      const { data, error } = await supabase
        .from('care_prescriptions')
        .select('*, care_doctors(*), care_appointments(*)')
        .order('created_at', { ascending: false })

      if (error) throw error
      set({ myPrescriptions: data || [] })
      return data || []
    } catch (err) {
      console.error('[OzoSarthi] Error fetching prescriptions:', err)
      return []
    } finally {
      set({ isLoadingPrescriptions: false })
    }
  },

  // =============================================
  // 5. PHARMACIES & LOCAL CHEMIST ORDERS
  // =============================================

  fetchPharmacies: async (city = 'Patna') => {
    set({ isLoadingPharmacies: true })
    try {
      const { data, error } = await supabase
        .from('care_pharmacies')
        .select('*')
        .eq('is_verified', true)
        .eq('is_active', true)
        .eq('city', city)

      if (error) throw error
      set({ pharmacies: data || [] })
      return data || []
    } catch (err) {
      console.error('[OzoSarthi] Error loading pharmacies:', err)
      return []
    } finally {
      set({ isLoadingPharmacies: false })
    }
  },

  // Upload prescription image to ImgBB directly
  uploadPrescriptionImage: async (file) => {
    if (!file) return null
    try {
      const apiKey = import.meta.env.VITE_IMGBB_API_KEY
      if (!apiKey) {
        // Fallback to Base64 data URL if env key missing
        return new Promise((resolve) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.readAsDataURL(file)
        })
      }

      const formData = new FormData()
      formData.append('image', file)
      formData.append('name', `prescription_${Date.now()}`)

      const response = await fetch(`https://api.imgbb.com/1/upload?key=${apiKey}`, {
        method: 'POST',
        body: formData
      })

      if (response.ok) {
        const resData = await response.json()
        if (resData?.data?.display_url || resData?.data?.url) {
          return resData.data.display_url || resData.data.url
        }
      }

      // Base64 fallback if ImgBB fails
      return new Promise((resolve) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.readAsDataURL(file)
      })
    } catch (err) {
      console.warn('[OzoSarthi] Prescription upload fallback:', err)
      return null
    }
  },

  // Place medicine order with local chemist
  createMedicineOrder: async (orderPayload) => {
    try {
      const orderNumber = `MED-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 90)}`
      const payload = {
        ...orderPayload,
        order_number: orderNumber,
        order_status: 'rx_review',
        payment_status: 'pending',
        created_at: new Date().toISOString()
      }

      const { data, error } = await supabase
        .from('care_medicine_orders')
        .insert([payload])
        .select('*, care_pharmacies(*)')
        .single()

      if (error) throw error

      toast.success(`Medicine Order #${orderNumber} sent to ${data.care_pharmacies?.store_name || 'Local Chemist'}!`)
      return data
    } catch (err) {
      console.error('[OzoSarthi] Error creating medicine order:', err)
      toast.error('Failed to submit medicine order: ' + (err.message || 'Error'))
      return null
    }
  },

  fetchMyMedicineOrders: async (customerPhone) => {
    if (!customerPhone) return []
    set({ isLoadingMedicineOrders: true })
    try {
      const { data, error } = await supabase
        .from('care_medicine_orders')
        .select('*, care_pharmacies(*), care_prescriptions(*)')
        .eq('customer_phone', customerPhone)
        .order('created_at', { ascending: false })

      if (error) throw error
      set({ myMedicineOrders: data || [] })
      return data || []
    } catch (err) {
      console.error('[OzoSarthi] Error fetching medicine orders:', err)
      return []
    } finally {
      set({ isLoadingMedicineOrders: false })
    }
  }
}))
