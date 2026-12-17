import React, { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Stethoscope,
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  Search,
  RefreshCw,
  ChevronRight,
  X,
  CreditCard,
  Landmark,
  ShieldCheck,
  Receipt,
  Sliders,
  Plus,
  Minus,
  RotateCcw,
  Lock,
  Bell,
  ArrowRight,
  Edit2,
  Download,
  AlertTriangle,
  Video,
  BadgeCheck,
  ShieldAlert,
  Phone,
  Info
} from 'lucide-react'
import { supabaseAdmin as supabase } from '../../lib/supabase'
import ToggleSwitch from '../../components/ui/ToggleSwitch'
import {
  DEFAULT_RECEPTION_DESK_PLANS,
  DEFAULT_CLINIC_PRO_FEATURES,
  normalizeReceptionConfig,
  hasActiveReceptionSubscription,
  getReceptionDaysRemaining
} from '../../utils/receptionSubscription'
import toast from 'react-hot-toast'

const maskAccount = (num = '') => {
  const s = String(num || '').trim()
  if (s.length <= 4) return s
  return `${'•'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`
}

const clampPct = (val, max = 90) => {
  const num = Number(val)
  if (!Number.isFinite(num)) return 0
  return Math.max(0, Math.min(max, Math.round(num * 10) / 10))
}

function InfoTip({ title, text }) {
  return (
    <span
      className="relative inline-flex items-center group/tip align-middle shrink-0"
      onClick={(e) => e.stopPropagation()}
    >
      <span
        tabIndex={0}
        role="button"
        aria-label={title || 'More info'}
        className="w-4 h-4 rounded-full inline-flex items-center justify-center text-gray-400 hover:text-emerald-500 hover:bg-emerald-500/10 focus:outline-none focus:text-emerald-500 transition-colors cursor-help"
      >
        <Info size={13} />
      </span>
      <span className="pointer-events-none opacity-0 translate-y-1 group-hover/tip:opacity-100 group-hover/tip:translate-y-0 group-focus-within/tip:opacity-100 group-focus-within/tip:translate-y-0 transition-all duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 sm:w-72 p-3 rounded-2xl bg-slate-900 dark:bg-[#0d1016] text-white border border-white/15 shadow-2xl z-50 text-left">
        {title && <span className="block text-[11px] font-black text-emerald-400 mb-0.5">{title}</span>}
        <span className="block text-[11px] font-medium text-slate-200 leading-relaxed normal-case tracking-normal">
          {text}
        </span>
      </span>
    </span>
  )
}

function CommissionSlider({ value, onChange, max = 50 }) {
  const safeVal = Math.max(0, Math.min(max, Number(value) || 0))
  const fillPct = Math.round((safeVal / max) * 100)

  return (
    <div className="relative flex items-center h-6">
      <div className="w-full h-2.5 rounded-full bg-gray-200 dark:bg-white/15 overflow-hidden pointer-events-none">
        <div
          className="h-full bg-gradient-to-r from-purple-500 to-fuchsia-500 rounded-full transition-all duration-150"
          style={{ width: `${fillPct}%` }}
        />
      </div>
      <input
        type="range"
        min="0"
        max={max}
        step="0.5"
        value={safeVal}
        onChange={(e) => onChange(Number(e.target.value))}
        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        aria-label="Commission Percentage Slider"
      />
      <div
        className="absolute w-5 h-5 rounded-full bg-white border-2 border-purple-500 shadow-md shadow-purple-500/30 pointer-events-none -translate-x-1/2 transition-all duration-150"
        style={{ left: `${fillPct}%` }}
      />
    </div>
  )
}

export default function CareDoctorPayoutsAdmin() {
  const [doctors, setDoctors] = useState([])
  const [allRequests, setAllRequests] = useState([])
  const [allSettlements, setAllSettlements] = useState([])
  const [allSubscriptions, setAllSubscriptions] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeViewTab, setActiveViewTab] = useState('overview') // 'overview' | 'requests' | 'ledger'
  const [listFilter, setListFilter] = useState('all') // 'all' | 'requests' | 'due'
  const [stats, setStats] = useState({
    totalOnlineGross: 0,
    totalCommission: 0,
    settledNet: 0,
    unpaidNet: 0,
    inEscrowActive: 0,
    pendingRequestsCount: 0,
    customRatesCount: 0
  })

  // Gateway Key Health from care-payment Edge Function
  const [gatewayHealth, setGatewayHealth] = useState(null)

  // Slide-over Drawer for selected doctor
  const [selectedDoctor, setSelectedDoctor] = useState(null)
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [doctorAppointments, setDoctorAppointments] = useState([])
  const [doctorPayouts, setDoctorPayouts] = useState([])
  const [doctorPendingRequest, setDoctorPendingRequest] = useState(null)
  const [payoutAccount, setPayoutAccount] = useState(null)
  const [loadingDrawer, setLoadingDrawer] = useState(false)
  const [selectedAptIds, setSelectedAptIds] = useState([])
  const [utrRef, setUtrRef] = useState('')
  const [payoutNotes, setPayoutNotes] = useState('')
  const [submittingPayout, setSubmittingPayout] = useState(false)
  const [verifyingAccount, setVerifyingAccount] = useState(false)

  // Per-Doctor Commission Editor in Drawer
  const [docCommInput, setDocCommInput] = useState('')
  const [applyToUnpaidVisits, setApplyToUnpaidVisits] = useState(true)
  const [savingDocComm, setSavingDocComm] = useState(false)
  const [syncingGlobalRates, setSyncingGlobalRates] = useState(false)

  // Per-Visit Commission Override inside Drawer
  const [editingAptId, setEditingAptId] = useState(null)
  const [editingAptPct, setEditingAptPct] = useState('')
  const [savingAptPct, setSavingAptPct] = useState(false)

  // Separate OzoCare Payment & Policy Configuration (independent from Mart payment_config)
  const [carePayConfig, setCarePayConfig] = useState({
    online_payment_enabled: false,
    cashfree_enabled: false,
    razorpay_enabled: false,
    pay_at_clinic_enabled: true,
    care_commission_pct: 5,
    min_payout_threshold: 500,
    payout_hold_hours: 0,
    teleconsult_prepaid_only: true,
    require_verified_payout_account: false,
    reception_desk_addon_enabled: true,
    reception_desk_plans: DEFAULT_RECEPTION_DESK_PLANS,
    clinic_pro_features: DEFAULT_CLINIC_PRO_FEATURES
  })
  const [savingCarePayConfig, setSavingCarePayConfig] = useState(false)
  const [subRevenueStats, setSubRevenueStats] = useState({ totalRevenue: 0, paidCount: 0 })

  const fetchGatewayHealth = async () => {
    try {
      const { data, error } = await supabase.functions.invoke('care-payment', {
        body: { action: 'get_gateway_health' }
      })
      if (!error && data?.success) {
        setGatewayHealth(data)
      }
    } catch (err) {
      console.warn('[CareDoctorPayouts] Gateway health ping skipped:', err)
    }
  }

  const fetchCarePaymentSettings = async () => {
    try {
      const { data } = await supabase
        .from('app_settings')
        .select('value')
        .eq('key', 'care_payment_config')
        .maybeSingle()

      if (data?.value) {
        const recCfg = normalizeReceptionConfig(data.value)
        setCarePayConfig({
          online_payment_enabled: !!data.value.online_payment_enabled,
          cashfree_enabled: !!data.value.cashfree_enabled,
          razorpay_enabled: !!data.value.razorpay_enabled,
          pay_at_clinic_enabled: data.value.pay_at_clinic_enabled !== false,
          care_commission_pct: Number(data.value.care_commission_pct ?? 5),
          min_payout_threshold: Number(data.value.min_payout_threshold ?? 500),
          payout_hold_hours: Number(data.value.payout_hold_hours ?? 0),
          teleconsult_prepaid_only: data.value.teleconsult_prepaid_only !== false,
          require_verified_payout_account: !!data.value.require_verified_payout_account,
          reception_desk_addon_enabled: recCfg.enabled,
          reception_desk_plans: recCfg.plans,
          clinic_pro_features: recCfg.features
        })
      }
    } catch (err) {
      console.warn('[CareDoctorPayouts] Failed to load care_payment_config:', err)
    }
  }

  const saveCarePaymentSettings = async (nextConfig = carePayConfig, customMessage = null) => {
    const nextOnline = !!nextConfig.online_payment_enabled
    const nextClinic = nextConfig.pay_at_clinic_enabled !== false

    if (!nextOnline && !nextClinic) {
      toast.error('At least one payment mode (Online or Pay at Clinic) must remain ON for patients.')
      return
    }

    setSavingCarePayConfig(true)
    try {
      const recCfg = normalizeReceptionConfig(nextConfig)
      const payload = {
        online_payment_enabled: nextOnline,
        cashfree_enabled: !!nextConfig.cashfree_enabled,
        razorpay_enabled: !!nextConfig.razorpay_enabled,
        pay_at_clinic_enabled: nextClinic,
        care_commission_pct: clampPct(nextConfig.care_commission_pct, 90),
        min_payout_threshold: Math.max(0, Math.round(Number(nextConfig.min_payout_threshold) || 0)),
        payout_hold_hours: Math.max(0, Math.round(Number(nextConfig.payout_hold_hours) || 0)),
        teleconsult_prepaid_only: nextConfig.teleconsult_prepaid_only !== false,
        require_verified_payout_account: !!nextConfig.require_verified_payout_account,
        reception_desk_addon_enabled: recCfg.enabled,
        reception_desk_plans: recCfg.plans,
        clinic_pro_features: recCfg.features
      }

      const { error } = await supabase
        .from('app_settings')
        .upsert({ key: 'care_payment_config', value: payload }, { onConflict: 'key' })

      if (error) throw error
      setCarePayConfig(payload)
      toast.success(
        customMessage ||
          (payload.online_payment_enabled
            ? 'OzoCare settings saved (Online Payments ON • Mart Untouched)'
            : 'OzoCare settings saved (Online Payments OFF • Mart Untouched)')
      )
    } catch (err) {
      console.error('[CareDoctorPayouts] Save config error:', err)
      toast.error('Failed to update Care payment settings')
    } finally {
      setSavingCarePayConfig(false)
    }
  }

  const fetchPayoutOverview = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const [docsRes, aptsRes, acctsRes, reqsRes, payoutsRes, subsRes] = await Promise.all([
        supabase.from('care_doctors').select('*').order('full_name'),
        supabase
          .from('care_appointments')
          .select('id, doctor_id, fee_amount, consultation_fee, platform_commission_amount, doctor_net_amount, payment_status, payout_status, status')
          .eq('payment_status', 'paid'),
        supabase.from('care_doctor_payout_accounts').select('*'),
        supabase
          .from('care_doctor_payout_requests')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('care_doctor_payouts')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('care_doctor_subscriptions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(150)
      ])

      const rawSubs = subsRes?.data || []
      const paidSubs = rawSubs.filter((s) => s.payment_status === 'paid')
      const subRev = paidSubs.reduce((acc, s) => acc + (Number(s.amount) || 0), 0)
      setSubRevenueStats({
        totalRevenue: subRev,
        paidCount: paidSubs.filter((s) => Number(s.amount) > 0).length
      })

      if (docsRes.error) throw docsRes.error
      if (aptsRes.error) throw aptsRes.error

      const docsList = docsRes.data || []
      const docsById = new Map(docsList.map((d) => [d.id, d]))
      const acctsByDoc = new Map((acctsRes.data || []).map((a) => [a.doctor_id, a]))

      setAllSubscriptions(
        rawSubs.map((s) => ({
          ...s,
          doctor: docsById.get(s.doctor_id) || null
        }))
      )

      const requestsEnriched = (reqsRes.data || []).map((r) => ({
        ...r,
        doctor: docsById.get(r.doctor_id) || null
      }))
      const pendingReqs = requestsEnriched.filter((r) => r.status === 'pending')
      const reqByDoc = new Map(pendingReqs.map((r) => [r.doctor_id, r]))

      const settlementsEnriched = (payoutsRes.data || []).map((p) => ({
        ...p,
        doctor: docsById.get(p.doctor_id) || null
      }))

      let globalGross = 0
      let globalComm = 0
      let globalSettled = 0
      let globalUnpaid = 0
      let globalEscrow = 0
      let customRatesCount = 0

      const processed = docsList.map((doc) => {
        if (doc.commission_pct != null) customRatesCount += 1
        const docApts = (aptsRes.data || []).filter((a) => a.doctor_id === doc.id)
        let gross = 0
        let commission = 0
        let settled = 0
        let unpaid = 0
        let unpaidCount = 0
        let escrow = 0
        let completedCount = 0

        docApts.forEach((a) => {
          const g = Number(a.fee_amount ?? a.consultation_fee ?? 0)
          const c = Number(a.platform_commission_amount ?? 0)
          const n = a.doctor_net_amount != null ? Number(a.doctor_net_amount) : Math.max(0, g - c)

          if (a.status === 'completed') {
            completedCount += 1
            gross += g
            commission += c
            if (a.payout_status === 'settled') {
              settled += n
              globalSettled += n
            } else {
              unpaid += n
              unpaidCount += 1
              globalUnpaid += n
            }
            globalGross += g
            globalComm += c
          } else if (a.status === 'booked' || a.status === 'in_consultation') {
            escrow += n
            globalEscrow += n
          }
        })

        return {
          ...doc,
          payoutAccount: acctsByDoc.get(doc.id) || null,
          pendingRequest: reqByDoc.get(doc.id) || null,
          onlineCompletedCount: completedCount,
          onlineGross: gross,
          onlineCommission: commission,
          settledNet: settled,
          unpaidNet: unpaid,
          unpaidCount,
          inEscrow: escrow
        }
      })

      processed.sort((a, b) => {
        if (!!b.pendingRequest !== !!a.pendingRequest) return b.pendingRequest ? 1 : -1
        if (b.unpaidNet !== a.unpaidNet) return b.unpaidNet - a.unpaidNet
        return (a.full_name || '').localeCompare(b.full_name || '')
      })

      setAllRequests(requestsEnriched)
      setAllSettlements(settlementsEnriched)
      setStats({
        totalOnlineGross: globalGross,
        totalCommission: globalComm,
        settledNet: globalSettled,
        unpaidNet: globalUnpaid,
        inEscrowActive: globalEscrow,
        pendingRequestsCount: pendingReqs.length,
        customRatesCount
      })
      setDoctors(processed)
    } catch (err) {
      console.error('[CareDoctorPayouts] Load error:', err)
      toast.error('Failed to load doctor payouts')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchPayoutOverview()
    fetchCarePaymentSettings()
    fetchGatewayHealth()
  }, [])

  const openDoctorDrawer = async (doc) => {
    setSelectedDoctor(doc)
    setIsDrawerOpen(true)
    setLoadingDrawer(true)
    setSelectedAptIds([])
    setUtrRef('')
    setPayoutNotes('')
    setEditingAptId(null)
    setDocCommInput(doc.commission_pct != null ? String(doc.commission_pct) : '')

    try {
      const [docRes, aptsRes, payoutsRes, acctRes, reqRes] = await Promise.all([
        supabase.from('care_doctors').select('*').eq('id', doc.id).single(),
        supabase
          .from('care_appointments')
          .select('*')
          .eq('doctor_id', doc.id)
          .eq('payment_status', 'paid')
          .eq('status', 'completed')
          .order('created_at', { ascending: false }),
        supabase
          .from('care_doctor_payouts')
          .select('*')
          .eq('doctor_id', doc.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('care_doctor_payout_accounts')
          .select('*')
          .eq('doctor_id', doc.id)
          .maybeSingle(),
        supabase
          .from('care_doctor_payout_requests')
          .select('*')
          .eq('doctor_id', doc.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle()
      ])

      if (docRes.data) {
        setSelectedDoctor((prev) => ({ ...prev, ...docRes.data }))
        setDocCommInput(docRes.data.commission_pct != null ? String(docRes.data.commission_pct) : '')
      }

      const apts = aptsRes.data || []
      setDoctorAppointments(apts)
      setDoctorPayouts(payoutsRes.data || [])
      setPayoutAccount(acctRes.data || null)
      setDoctorPendingRequest(reqRes.data || null)
      setSelectedAptIds(apts.filter((a) => a.payout_status !== 'settled').map((a) => a.id))
    } catch (err) {
      toast.error('Failed to load doctor settlement details')
    } finally {
      setLoadingDrawer(false)
    }
  }

  const handleSyncGlobalUnpaidVisits = async () => {
    setSyncingGlobalRates(true)
    try {
      await saveCarePaymentSettings(carePayConfig)
      const { data: count, error } = await supabase.rpc('sync_unpaid_care_commissions')
      if (error) throw error
      toast.success(`Synced ${count || 0} unsettled visit(s) to ${globalPctNum}% Global Rate (custom doctor rates preserved)!`)
      await fetchPayoutOverview(true)
    } catch (err) {
      toast.error(err.message || 'Failed to sync unsettled visits')
    } finally {
      setSyncingGlobalRates(false)
    }
  }

  const handleVerifyDoctorAccount = async (nextVerified) => {
    if (!selectedDoctor || !payoutAccount) return
    setVerifyingAccount(true)
    try {
      const { error } = await supabase.rpc('verify_doctor_payout_account', {
        p_doctor_id: selectedDoctor.id,
        p_verified: nextVerified
      })
      if (error) throw error
      toast.success(nextVerified ? 'Doctor UPI / Bank Account verified!' : 'Verification removed')
      setPayoutAccount((prev) => (prev ? { ...prev, is_verified: nextVerified } : prev))
      await fetchPayoutOverview(true)
    } catch (err) {
      toast.error(err.message || 'Failed to update account verification')
    } finally {
      setVerifyingAccount(false)
    }
  }

  const handleSaveDoctorCommission = async (overridePct = docCommInput) => {
    if (!selectedDoctor) return
    const isReset = overridePct === '' || overridePct === null
    const pctVal = isReset ? null : clampPct(overridePct, 90)

    setSavingDocComm(true)
    try {
      const { data: updatedAptsCount, error } = await supabase.rpc('update_doctor_commission_rate', {
        p_doctor_id: selectedDoctor.id,
        p_commission_pct: pctVal,
        p_apply_to_unpaid: applyToUnpaidVisits
      })

      if (error) throw error

      const effectiveLabel = isReset
        ? `Global Default (${carePayConfig.care_commission_pct}%)`
        : `${pctVal}%`

      toast.success(
        applyToUnpaidVisits && updatedAptsCount > 0
          ? `Commission set to ${effectiveLabel} & recalculated ${updatedAptsCount} unpaid visit(s)!`
          : `Commission set to ${effectiveLabel} for ${selectedDoctor.full_name}`
      )

      setDocCommInput(isReset ? '' : String(pctVal))
      await fetchPayoutOverview(true)
      await openDoctorDrawer({ ...selectedDoctor, commission_pct: pctVal })
    } catch (err) {
      console.error('[CareDoctorPayouts] Commission update error:', err)
      toast.error(err.message || 'Failed to update doctor commission')
    } finally {
      setSavingDocComm(false)
    }
  }

  const handleSaveSingleVisitCommission = async (aptId) => {
    const pct = clampPct(editingAptPct, 90)
    setSavingAptPct(true)
    try {
      const { error } = await supabase.rpc('adjust_care_appointment_commission', {
        p_appointment_id: aptId,
        p_commission_pct: pct
      })
      if (error) throw error
      toast.success(`Visit split updated (${pct}% commission)`)
      setEditingAptId(null)
      await fetchPayoutOverview(true)
      await openDoctorDrawer(selectedDoctor)
    } catch (err) {
      toast.error(err.message || 'Failed to adjust visit commission')
    } finally {
      setSavingAptPct(false)
    }
  }

  const handleRejectRequest = async (reqId) => {
    try {
      const { error } = await supabase.rpc('reject_doctor_payout_request', {
        p_request_id: reqId,
        p_admin_note: payoutNotes.trim() || 'Rejected by Admin — contact support'
      })
      if (error) throw error
      toast.success('Withdrawal request rejected (balance remains in doctor wallet)')
      await fetchPayoutOverview(true)
      if (selectedDoctor) await openDoctorDrawer(selectedDoctor)
    } catch (err) {
      toast.error(err.message || 'Failed to reject request')
    }
  }

  const handleSettlePayout = async (e) => {
    e.preventDefault()
    if (!selectedDoctor || selectedAptIds.length === 0) {
      toast.error('Select at least one unpaid online consultation')
      return
    }
    if (!utrRef.trim()) {
      toast.error('Enter UTR / Bank Transfer Reference')
      return
    }

    const method = payoutAccount?.preferred_method || doctorPendingRequest?.payout_method || 'upi'
    const destination =
      method === 'upi'
        ? (payoutAccount?.upi_id || doctorPendingRequest?.payout_destination || 'UPI Manual Transfer')
        : (`${payoutAccount?.bank_name || 'Bank'} ${maskAccount(payoutAccount?.account_number || '')}`.trim() || doctorPendingRequest?.payout_destination || 'Bank Transfer')

    setSubmittingPayout(true)
    try {
      const { error } = await supabase.rpc('settle_doctor_payout', {
        p_doctor_id: selectedDoctor.id,
        p_appointment_ids: selectedAptIds,
        p_payout_method: method,
        p_payout_destination: destination,
        p_utr_reference: utrRef.trim(),
        p_notes: payoutNotes.trim() || null
      })

      if (error) throw error
      toast.success('Doctor payout settled & UTR receipt generated!')
      setUtrRef('')
      setPayoutNotes('')
      await fetchPayoutOverview(true)
      await openDoctorDrawer(selectedDoctor)
    } catch (err) {
      console.error('[CareDoctorPayouts] Settle error:', err)
      toast.error(err.message || 'Failed to settle payout')
    } finally {
      setSubmittingPayout(false)
    }
  }

  const handleExportLedgerCsv = () => {
    if (allSettlements.length === 0) {
      toast.error('No settlements to export yet')
      return
    }
    const headers = ['Settled At', 'Doctor Name', 'Reg No', 'Visits', 'Method', 'Destination', 'UTR Reference', 'Gross INR', 'Commission INR', 'Net Paid INR', 'Notes']
    const rows = allSettlements.map((s) => [
      new Date(s.created_at).toISOString(),
      s.doctor?.full_name || s.doctor_id,
      s.doctor?.council_registration_number || '',
      s.appointment_ids?.length || 0,
      s.payout_method || '',
      s.payout_destination || '',
      s.utr_reference || '',
      s.gross_amount || 0,
      s.commission_amount || 0,
      s.net_payout_amount || 0,
      (s.notes || '').replace(/"/g, '""')
    ])
    const csv = [headers.join(','), ...rows.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `ozocare-doctor-settlements-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Settlement ledger exported as CSV')
  }

  const filteredDoctors = doctors.filter((d) => {
    if (listFilter === 'requests' && !d.pendingRequest) return false
    if (listFilter === 'due' && d.unpaidNet <= 0) return false
    if (!searchQuery.trim()) return true
    const q = searchQuery.trim().toLowerCase()
    return (
      d.full_name?.toLowerCase().includes(q) ||
      d.council_registration_number?.toLowerCase().includes(q) ||
      d.city?.toLowerCase().includes(q) ||
      d.phone?.toLowerCase().includes(q)
    )
  })

  const unpaidAptsInDrawer = doctorAppointments.filter((a) => a.payout_status !== 'settled')
  const selectedGrossTotal = unpaidAptsInDrawer
    .filter((a) => selectedAptIds.includes(a.id))
    .reduce((sum, a) => sum + Number(a.fee_amount ?? a.consultation_fee ?? 0), 0)
  const selectedCommTotal = unpaidAptsInDrawer
    .filter((a) => selectedAptIds.includes(a.id))
    .reduce((sum, a) => sum + Number(a.platform_commission_amount ?? 0), 0)
  const selectedTotal = unpaidAptsInDrawer
    .filter((a) => selectedAptIds.includes(a.id))
    .reduce((sum, a) => sum + Number(a.doctor_net_amount ?? a.fee_amount ?? a.consultation_fee ?? 0), 0)

  const globalPctNum = clampPct(carePayConfig.care_commission_pct, 90)
  const sampleFee = 500
  const sampleComm = Math.round((sampleFee * globalPctNum) / 100)
  const sampleDocNet = Math.max(0, sampleFee - sampleComm)
  const activeDocCommPct = docCommInput !== '' ? clampPct(docCommInput, 90) : globalPctNum

  const selectedOnlineGatewayConfigured = carePayConfig.cashfree_enabled
    ? gatewayHealth?.cashfree?.configured
    : carePayConfig.razorpay_enabled
      ? gatewayHealth?.razorpay?.configured
      : false

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 text-left max-w-7xl mx-auto font-sans">
      {/* Clean Matte Header */}
      <div className="bg-white dark:bg-[#141416] border border-gray-200/80 dark:border-white/[0.07] rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full">
              OzoCare Payments &amp; Payouts
            </span>
            {stats.pendingRequestsCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveViewTab('requests')}
                className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 bg-amber-500/15 hover:bg-amber-500/25 px-3 py-1 rounded-full flex items-center gap-1.5 cursor-pointer"
              >
                <Bell size={12} /> {stats.pendingRequestsCount} Pending Withdrawal(s)
              </button>
            )}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-2 flex items-center gap-2 flex-wrap">
            <span>Doctor Payouts &amp; Commission Engine</span>
            <InfoTip
              title="How Platform Flow Works"
              text={`Patient online payments collect 100% into your Razorpay/Cashfree account first, then ${globalPctNum}% platform commission is deducted, and you settle the doctor's share via UPI / Bank UTR.`}
            />
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <Link
            to="/admin/care/earnings"
            className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
          >
            <TrendingUp size={14} />
            <span>Care Earnings &amp; Payments</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setRefreshing(true)
              fetchPayoutOverview(true)
              fetchGatewayHealth()
            }}
            className="px-4 py-2.5 rounded-2xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-800 dark:text-white flex items-center gap-2 cursor-pointer"
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh Ledger</span>
          </button>
        </div>
      </div>

      {/* Top Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'overview', label: 'Controls & Doctor Balances', icon: Sliders },
          { id: 'requests', label: `Withdrawal Requests (${allRequests.length})`, badge: stats.pendingRequestsCount, icon: Bell },
          { id: 'ledger', label: `UTR Settlement Ledger (${allSettlements.length})`, icon: Receipt },
          {
            id: 'subscriptions',
            label: `Reception Subscribers (${doctors.filter((d) => hasActiveReceptionSubscription(d)).length})`,
            icon: Phone
          }
        ].map((tab) => {
          const Icon = tab.icon
          const active = activeViewTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveViewTab(tab.id)}
              className={`px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center gap-2 cursor-pointer transition-all ${
                active
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                  : 'bg-white dark:bg-[#1a1a1a] border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/40'
              }`}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                  active ? 'bg-white text-emerald-700' : 'bg-amber-500 text-white'
                }`}>
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {activeViewTab === 'overview' && (
        <>
          {/* SECTION 1: PAYMENT GATEWAYS */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-black inline-flex items-center justify-center">
                  01
                </span>
                <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-500" />
                  <span>Payment Gateways</span>
                </h3>
                <InfoTip
                  title="Online & Clinic Payment Routing"
                  text="Independently control OzoCare consultation payment methods (Cashfree, Razorpay, or Pay at Clinic cash) without affecting OZO Mart checkout settings."
                />
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-700 dark:text-sky-300">
                  Mart Untouched
                </span>
              </div>

              <button
                type="button"
                disabled={savingCarePayConfig}
                onClick={() => {
                  const nextOnline = !carePayConfig.online_payment_enabled
                  const next = {
                    ...carePayConfig,
                    online_payment_enabled: nextOnline,
                    cashfree_enabled:
                      nextOnline && !carePayConfig.cashfree_enabled && !carePayConfig.razorpay_enabled
                        ? true
                        : carePayConfig.cashfree_enabled,
                    pay_at_clinic_enabled: !nextOnline && !carePayConfig.pay_at_clinic_enabled ? true : carePayConfig.pay_at_clinic_enabled
                  }
                  saveCarePaymentSettings(next)
                }}
                className={`px-4 py-2 rounded-2xl text-xs font-black flex items-center gap-2 transition-all cursor-pointer shrink-0 shadow-sm disabled:opacity-50 ${
                  carePayConfig.online_payment_enabled
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-600/20'
                    : 'bg-gray-200 dark:bg-white/15 hover:bg-gray-300 dark:hover:bg-white/20 text-gray-800 dark:text-white'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${carePayConfig.online_payment_enabled ? 'bg-white animate-pulse' : 'bg-gray-400'}`} />
                <span>{carePayConfig.online_payment_enabled ? 'Online Payment: ON' : 'Online Payment: OFF'}</span>
              </button>
            </div>

            {carePayConfig.online_payment_enabled && gatewayHealth && selectedOnlineGatewayConfigured === false && (
              <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/40 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle size={15} className="text-amber-500 shrink-0" />
                <span>
                  Active gateway secrets are missing on <code className="font-mono">care-payment</code> Edge Function.
                </span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={savingCarePayConfig}
                onClick={() => {
                  const next = {
                    ...carePayConfig,
                    cashfree_enabled: !carePayConfig.cashfree_enabled,
                    razorpay_enabled: !carePayConfig.cashfree_enabled ? false : carePayConfig.razorpay_enabled
                  }
                  saveCarePaymentSettings(next)
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  carePayConfig.cashfree_enabled
                    ? 'bg-gray-50 dark:bg-white/[0.05] border-gray-300 dark:border-white/20'
                    : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.07] hover:border-gray-300 dark:hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>Cashfree</span>
                    <InfoTip
                      title="Cashfree Platform Collection"
                      text="Patients pay into your Cashfree merchant account via UPI, Cards, or Netbanking. Server verifies order_status before confirming the appointment."
                    />
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                    carePayConfig.cashfree_enabled ? 'bg-emerald-600 text-white' : 'bg-gray-300 dark:bg-white/15 text-gray-700 dark:text-gray-200'
                  }`}>
                    {carePayConfig.cashfree_enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                {gatewayHealth?.cashfree && (
                  <p className={`text-[11px] font-bold mt-2 ${
                    gatewayHealth.cashfree.configured ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    {gatewayHealth.cashfree.configured
                      ? `✓ Keys Ready (${gatewayHealth.cashfree.mode})`
                      : '⚠ Keys Not Set'}
                  </p>
                )}
              </button>

              <button
                type="button"
                disabled={savingCarePayConfig}
                onClick={() => {
                  const next = {
                    ...carePayConfig,
                    razorpay_enabled: !carePayConfig.razorpay_enabled,
                    cashfree_enabled: !carePayConfig.razorpay_enabled ? false : carePayConfig.cashfree_enabled
                  }
                  saveCarePaymentSettings(next)
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  carePayConfig.razorpay_enabled
                    ? 'bg-gray-50 dark:bg-white/[0.05] border-gray-300 dark:border-white/20'
                    : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.07] hover:border-gray-300 dark:hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>Razorpay</span>
                    <InfoTip
                      title="Razorpay Platform Collection"
                      text="Patients pay into your Razorpay account first. Used for consultations and doctor Reception Desk subscription renewals."
                    />
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                    carePayConfig.razorpay_enabled ? 'bg-sky-600 text-white' : 'bg-gray-300 dark:bg-white/15 text-gray-700 dark:text-gray-200'
                  }`}>
                    {carePayConfig.razorpay_enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                {gatewayHealth?.razorpay && (
                  <p className={`text-[11px] font-bold mt-2 ${
                    gatewayHealth.razorpay.configured ? 'text-sky-600 dark:text-sky-400' : 'text-amber-600 dark:text-amber-400'
                  }`}>
                    {gatewayHealth.razorpay.configured
                      ? `✓ Keys Ready (${gatewayHealth.razorpay.mode})`
                      : '⚠ Keys Not Set'}
                  </p>
                )}
              </button>

              <button
                type="button"
                disabled={savingCarePayConfig}
                onClick={() => {
                  const next = { ...carePayConfig, pay_at_clinic_enabled: !carePayConfig.pay_at_clinic_enabled }
                  saveCarePaymentSettings(next)
                }}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  carePayConfig.pay_at_clinic_enabled
                    ? 'bg-gray-50 dark:bg-white/[0.05] border-gray-300 dark:border-white/20'
                    : 'bg-gray-50 dark:bg-white/[0.02] border-gray-200 dark:border-white/[0.07] hover:border-gray-300 dark:hover:border-white/15'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>Pay at Clinic</span>
                    <InfoTip
                      title="Cash at Clinic Counter"
                      text="Allows patients booking In-Clinic OPD tokens to pay cash directly at the doctor's reception counter with 0% platform deduction."
                    />
                  </span>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                    carePayConfig.pay_at_clinic_enabled ? 'bg-amber-600 text-white' : 'bg-gray-300 dark:bg-white/15 text-gray-700 dark:text-gray-200'
                  }`}>
                    {carePayConfig.pay_at_clinic_enabled ? 'ON' : 'OFF'}
                  </span>
                </div>
                <p className="text-[11px] font-bold text-gray-500 dark:text-gray-400 mt-2">
                  {carePayConfig.online_payment_enabled
                    ? (carePayConfig.pay_at_clinic_enabled ? 'OPD Cash Enabled (0% cut)' : 'All Visits Prepaid Online')
                    : 'Required Fallback Active'}
                </p>
              </button>
            </div>
          </div>

          {/* SECTION 2: COMMISSION & PAYOUT RULES */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-6 h-6 rounded-lg bg-purple-500/15 text-purple-600 dark:text-purple-400 text-[11px] font-black inline-flex items-center justify-center">
                  02
                </span>
                <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Sliders size={16} className="text-purple-500" />
                  <span>Commission &amp; Payout Rules</span>
                </h3>
                <InfoTip
                  title="Commission & Settlement Engine"
                  text="Set global platform commission (0%–90%), minimum withdrawal limit, cooling hold period after each completed visit, and security checks before doctors can request payout."
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                <button
                  type="button"
                  disabled={syncingGlobalRates || savingCarePayConfig}
                  onClick={handleSyncGlobalUnpaidVisits}
                  className="px-3.5 py-2 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 border border-gray-200 dark:border-white/15 text-gray-800 dark:text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  {syncingGlobalRates ? 'Syncing...' : `Sync Unpaid (${globalPctNum}%)`}
                </button>
                <button
                  type="button"
                  disabled={savingCarePayConfig}
                  onClick={() =>
                    saveCarePaymentSettings(
                      carePayConfig,
                      `Saved Commission (${globalPctNum}%), Threshold (₹${Number(carePayConfig.min_payout_threshold || 0)}), Hold (${carePayConfig.payout_hold_hours}h) & Policies`
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black shadow-md shadow-purple-600/20 cursor-pointer disabled:opacity-50"
                >
                  {savingCarePayConfig ? 'Saving...' : 'Save Commission Rules'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
              {/* Commission Slider + Steppers */}
              <div className="lg:col-span-7 flex flex-col justify-between space-y-4 bg-gray-50 dark:bg-[#22242b] p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-white/15">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-200">
                      Global Commission Rate (%)
                    </span>
                    <InfoTip
                      title="Global Platform Fee"
                      text={
                        stats.customRatesCount > 0
                          ? `Applies to all doctors except ${stats.customRatesCount} doctor(s) with a custom rate override. Adjust anytime from 0% to 90%.`
                          : 'Default platform commission deducted from every paid online visit. You can also set per-doctor custom rates inside any doctor drawer below.'
                      }
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCarePayConfig((prev) => ({ ...prev, care_commission_pct: clampPct(Number(prev.care_commission_pct || 0) - 5, 90) }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200 dark:border-white/10 text-xs font-black text-gray-800 dark:text-white cursor-pointer"
                      >
                        -5%
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCarePayConfig((prev) => ({ ...prev, care_commission_pct: clampPct(Number(prev.care_commission_pct || 0) - 1, 90) }))
                        }
                        className="p-2 rounded-lg bg-white dark:bg-white/10 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white cursor-pointer"
                        title="Decrease 1%"
                      >
                        <Minus size={14} />
                      </button>
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min="0"
                          max="90"
                          step="0.5"
                          value={carePayConfig.care_commission_pct}
                          onChange={(e) =>
                            setCarePayConfig((prev) => ({ ...prev, care_commission_pct: e.target.value }))
                          }
                          className="w-20 text-center pl-2 pr-6 py-1.5 rounded-xl bg-white dark:bg-[#14161b] border border-purple-400 dark:border-purple-500/60 font-mono font-black text-sm text-gray-900 dark:text-white outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                        />
                        <span className="absolute right-2.5 text-xs font-black text-purple-600 dark:text-purple-400 pointer-events-none">%</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setCarePayConfig((prev) => ({ ...prev, care_commission_pct: clampPct(Number(prev.care_commission_pct || 0) + 1, 90) }))
                        }
                        className="p-2 rounded-lg bg-white dark:bg-white/10 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-white cursor-pointer"
                        title="Increase 1%"
                      >
                        <Plus size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCarePayConfig((prev) => ({ ...prev, care_commission_pct: clampPct(Number(prev.care_commission_pct || 0) + 5, 90) }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-white/10 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200 dark:border-white/10 text-xs font-black text-gray-800 dark:text-white cursor-pointer"
                      >
                        +5%
                      </button>
                    </div>
                  </div>

                  <CommissionSlider
                    value={Math.min(50, globalPctNum)}
                    max={50}
                    onChange={(val) =>
                      setCarePayConfig((prev) => ({ ...prev, care_commission_pct: val }))
                    }
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-bold text-gray-500 dark:text-gray-300 mr-1">Quick Presets:</span>
                    {[0, 5, 10, 15, 20, 25, 30].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCarePayConfig((prev) => ({ ...prev, care_commission_pct: preset }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer transition-colors ${
                          globalPctNum === preset
                            ? 'bg-purple-600 text-white shadow-sm'
                            : 'bg-white dark:bg-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200/80 dark:border-white/10'
                        }`}
                      >
                        {preset}%
                      </button>
                    ))}
                  </div>

                  {/* Live Revenue Split Bar */}
                  <div className="pt-3 border-t border-gray-200/80 dark:border-white/10 space-y-2">
                    <div className="flex items-center justify-between text-xs sm:text-sm font-bold gap-2 flex-wrap">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        Doctor Keeps: ₹{sampleDocNet} ({(100 - globalPctNum).toFixed(1).replace(/\.0$/, '')}%)
                      </span>
                      <span className="text-purple-600 dark:text-purple-300">
                        Your Cut: ₹{sampleComm} ({globalPctNum}%) on ₹{sampleFee}
                      </span>
                    </div>
                    <div className="w-full h-2.5 rounded-full overflow-hidden bg-gray-200 dark:bg-white/10 flex">
                      <div
                        className="h-full bg-emerald-500 transition-all duration-200"
                        style={{ width: `${Math.max(0, 100 - globalPctNum)}%` }}
                      />
                      <div
                        className="h-full bg-purple-500 transition-all duration-200"
                        style={{ width: `${Math.min(100, globalPctNum)}%` }}
                      />
                    </div>
                  </div>
                </div>

              {/* Threshold + Hold Window */}
              <div className="lg:col-span-5 flex flex-col justify-between space-y-4 bg-gray-50 dark:bg-[#22242b] p-4 sm:p-5 rounded-2xl border border-gray-200 dark:border-white/15">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-200">
                        Minimum Payout Limit (₹)
                      </span>
                      <InfoTip
                        title="Withdrawal Threshold"
                        text="Doctors can submit a payout request only after their completed net balance reaches this minimum amount (YouTube-style threshold)."
                      />
                    </div>
                  </div>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-base font-black text-gray-500 dark:text-gray-400">₹</span>
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={carePayConfig.min_payout_threshold}
                      onChange={(e) =>
                        setCarePayConfig((prev) => ({ ...prev, min_payout_threshold: e.target.value }))
                      }
                      className="w-full pl-8 pr-4 py-2 rounded-xl bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/15 font-mono font-black text-sm text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[0, 500, 1000, 2000, 5000].map((amt) => (
                      <button
                        key={amt}
                        type="button"
                        onClick={() => setCarePayConfig((prev) => ({ ...prev, min_payout_threshold: amt }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer transition-colors ${
                          Number(carePayConfig.min_payout_threshold) === amt
                            ? 'bg-emerald-600 text-white shadow-sm'
                            : 'bg-white dark:bg-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200/80 dark:border-white/10'
                        }`}
                      >
                        {amt === 0 ? 'No Limit (₹0)' : `₹${amt.toLocaleString('en-IN')}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Settlement Cooling Hold */}
                <div className="pt-3 border-t border-gray-200/80 dark:border-white/10 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-200">
                      Waiting Time Before Payout
                    </span>
                    <InfoTip
                      title="Cooling Safety Hold"
                      text="Safety hold duration after a consultation is marked completed before the doctor can withdraw those funds (0h = Immediately withdrawable)."
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { h: 0, label: 'Immediate (0h)' },
                      { h: 24, label: '1 Day (24h)' },
                      { h: 48, label: '2 Days (48h)' },
                      { h: 168, label: '7 Days' }
                    ].map((opt) => (
                      <button
                        key={opt.h}
                        type="button"
                        onClick={() => setCarePayConfig((prev) => ({ ...prev, payout_hold_hours: opt.h }))}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black cursor-pointer transition-colors ${
                          Number(carePayConfig.payout_hold_hours) === opt.h
                            ? 'bg-sky-600 text-white shadow-sm'
                            : 'bg-white dark:bg-white/10 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-white/20 border border-gray-200/80 dark:border-white/10'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Enforcement Security Toggles */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div
                onClick={() =>
                  setCarePayConfig((prev) => ({
                    ...prev,
                    teleconsult_prepaid_only: !prev.teleconsult_prepaid_only
                  }))
                }
                className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
                    <Video size={16} />
                  </div>
                  <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>Require Online Pay for Video Calls</span>
                    <InfoTip
                      title="Prepaid Teleconsult Enforcement"
                      text="When enabled, patients must pay online before a Video Call appointment is booked (Pay at Clinic cash is blocked for video calls)."
                    />
                  </span>
                </div>
                <ToggleSwitch
                  checked={carePayConfig.teleconsult_prepaid_only}
                  onChange={(nextVal) =>
                    setCarePayConfig((prev) => ({ ...prev, teleconsult_prepaid_only: nextVal }))
                  }
                  color="sky"
                  ariaLabel="Require Online Pay for Video Calls"
                />
              </div>

              <div
                onClick={() =>
                  setCarePayConfig((prev) => ({
                    ...prev,
                    require_verified_payout_account: !prev.require_verified_payout_account
                  }))
                }
                className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex items-center justify-between gap-3 cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-8 h-8 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <BadgeCheck size={16} />
                  </div>
                  <span className="text-xs sm:text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <span>Verify Doctor&apos;s Bank / UPI First</span>
                    <InfoTip
                      title="Verified Payout Account Gate"
                      text="Requires Admin verification of a doctor's saved UPI ID or Bank Account before the doctor is allowed to submit any withdrawal request."
                    />
                  </span>
                </div>
                <ToggleSwitch
                  checked={carePayConfig.require_verified_payout_account}
                  onChange={(nextVal) =>
                    setCarePayConfig((prev) => ({ ...prev, require_verified_payout_account: nextVal }))
                  }
                  color="emerald"
                  ariaLabel="Verify Doctor Bank or UPI First"
                />
              </div>
            </div>
          </div>

          {/* SECTION 3: CLINIC RECEPTION DESK SUBSCRIPTION PLANS */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="w-6 h-6 rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400 text-[11px] font-black inline-flex items-center justify-center">
                  03
                </span>
                <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Phone size={16} className="text-teal-500" />
                  <span>OzoCare Clinic Pro Plans</span>
                </h3>
                <InfoTip
                  title="Clinic Pro Add-On Features"
                  text="Doctors subscribe to unlock: (1) Public Clinic Address & 1-Tap Google Maps Directions before booking, (2) Direct Call Clinic & WhatsApp buttons, (3) Priority Top Placement + Pro Clinic badge, and (4) Custom Public Clinic Notice banner. Days stack automatically on renewal."
                />
                {subRevenueStats.paidCount > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                    ₹{subRevenueStats.totalRevenue.toLocaleString('en-IN')} earned ({subRevenueStats.paidCount} paid)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setActiveViewTab('subscriptions')}
                  className="px-3 py-2 rounded-xl bg-teal-500/10 hover:bg-teal-500/20 text-teal-600 dark:text-teal-300 text-xs font-black cursor-pointer transition-colors"
                >
                  Subscribers ({doctors.filter((d) => hasActiveReceptionSubscription(d)).length}) →
                </button>
                <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-gray-100 dark:bg-[#22242b] border border-gray-200 dark:border-white/15">
                  <ToggleSwitch
                    checked={carePayConfig.reception_desk_addon_enabled !== false}
                    onChange={(nextVal) =>
                      setCarePayConfig((prev) => ({ ...prev, reception_desk_addon_enabled: nextVal }))
                    }
                    color="teal"
                    size="sm"
                    label={carePayConfig.reception_desk_addon_enabled !== false ? 'Enabled' : 'Disabled'}
                  />
                </div>
                <button
                  type="button"
                  disabled={savingCarePayConfig}
                  onClick={() =>
                    saveCarePaymentSettings(
                      carePayConfig,
                      'Saved Clinic Reception Desk subscription pricing & plan settings'
                    )
                  }
                  className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-black shadow-md shadow-teal-600/20 cursor-pointer disabled:opacity-50"
                >
                  {savingCarePayConfig ? 'Saving...' : 'Save Plans'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {(carePayConfig.reception_desk_plans || DEFAULT_RECEPTION_DESK_PLANS).map((plan) => (
                    <div
                      key={plan.id}
                      className={`p-4 rounded-2xl border space-y-3 transition-all ${
                        plan.enabled !== false
                          ? 'bg-gray-50 dark:bg-[#22242b] border-gray-200 dark:border-white/15'
                          : 'bg-gray-50/50 dark:bg-[#1a1b20] border-gray-200/60 dark:border-white/5 opacity-65'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-black uppercase tracking-wider text-teal-600 dark:text-teal-400 block">
                            {plan.badge || plan.id}
                          </span>
                          <input
                            type="text"
                            value={plan.name}
                            onChange={(e) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                reception_desk_plans: (prev.reception_desk_plans || DEFAULT_RECEPTION_DESK_PLANS).map((p) =>
                                  p.id === plan.id ? { ...p, name: e.target.value } : p
                                )
                              }))
                            }
                            className="text-sm font-black text-gray-900 dark:text-white bg-transparent border-b border-transparent focus:border-teal-500 outline-none w-36"
                          />
                        </div>
                        <ToggleSwitch
                          checked={plan.enabled !== false}
                          onChange={(nextVal) =>
                            setCarePayConfig((prev) => ({
                              ...prev,
                              reception_desk_plans: (prev.reception_desk_plans || DEFAULT_RECEPTION_DESK_PLANS).map((p) =>
                                p.id === plan.id ? { ...p, enabled: nextVal } : p
                              )
                            }))
                          }
                          color="teal"
                          size="sm"
                          label={plan.enabled !== false ? 'ON' : 'OFF'}
                          ariaLabel={`Toggle ${plan.name}`}
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 block mb-1">Price (₹)</label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={plan.price}
                            onChange={(e) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                reception_desk_plans: (prev.reception_desk_plans || DEFAULT_RECEPTION_DESK_PLANS).map((p) =>
                                  p.id === plan.id ? { ...p, price: e.target.value } : p
                                )
                              }))
                            }
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/15 font-mono font-black text-sm text-gray-900 dark:text-white outline-none focus:border-teal-500"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-bold uppercase text-gray-500 dark:text-gray-400 block mb-1">Days</label>
                          <input
                            type="number"
                            min="1"
                            step="1"
                            value={plan.duration_days}
                            onChange={(e) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                reception_desk_plans: (prev.reception_desk_plans || DEFAULT_RECEPTION_DESK_PLANS).map((p) =>
                                  p.id === plan.id ? { ...p, duration_days: e.target.value } : p
                                )
                              }))
                            }
                            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/15 font-mono font-black text-sm text-gray-900 dark:text-white outline-none focus:border-teal-500"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
            </div>

            {/* Admin Feature Builder Matrix (Every Clinic Pro / Free Tier Rule Toggleable 1-Click) */}
            <div className="pt-4 border-t border-gray-200/80 dark:border-white/10 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-gray-700 dark:text-gray-200">
                    Plan Features &amp; Free-Tier Controls
                  </span>
                  <InfoTip
                    title="Admin Feature Matrix"
                    text="Toggle individual perks included in Clinic Pro and free-tier rules on or off anytime. Changes apply across Patient UI, Doctor Portal, and database booking validation once saved."
                  />
                </div>
                <span className="text-[11px] font-bold text-gray-400">
                  Toggle ON/OFF then click Save Plans
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {[
                  {
                    key: 'require_pro_for_in_clinic',
                    label: 'Lock In-Clinic OPD to Pro',
                    tip: 'Free doctors only show Clinic Name + Video Call hours & Video Consult booking. In-Clinic OPD timings and bookings unlock only with Clinic Pro.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_address_map_enabled',
                    label: 'Address & GPS Map Pin',
                    tip: 'Shows exact street clinic address, landmark, and GPS coordinates on public profile before booking.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_contact_buttons_enabled',
                    label: 'Direct Call & WhatsApp',
                    tip: 'Unlocks Call Clinic and WhatsApp Reception buttons on the public doctor profile.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_priority_listing_enabled',
                    label: 'Priority Search + Pro Badge',
                    tip: 'Ranks Clinic Pro doctors above standard doctors and shows a Pro badge in search results.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_clinic_gallery_enabled',
                    label: 'Clinic Photo Gallery (4 Max)',
                    tip: 'Lets Clinic Pro doctors upload and display up to 4 clinic exterior/interior photos publicly.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_rx_branding_enabled',
                    label: 'Custom Rx Logo & Re-Book QR',
                    tip: 'Prints doctor clinic logo and direct re-booking QR code on every Digital e-Prescription.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_clinic_notice_enabled',
                    label: 'Public Clinic Notice Banner',
                    tip: 'Displays custom walk-in / camp announcement banner on the doctor profile.',
                    color: 'teal'
                  },
                  {
                    key: 'pro_analytics_enabled',
                    label: 'Profile Views & Click Analytics',
                    tip: 'Shows monthly profile views, Call, WhatsApp, and Map direction click counts inside Doctor Portal.',
                    color: 'teal'
                  }
                ].map((feat) => {
                  const featObj = { ...DEFAULT_CLINIC_PRO_FEATURES, ...(carePayConfig.clinic_pro_features || {}) }
                  const isOn = Boolean(featObj[feat.key])
                  return (
                    <div
                      key={feat.key}
                      onClick={() =>
                        setCarePayConfig((prev) => ({
                          ...prev,
                          clinic_pro_features: {
                            ...DEFAULT_CLINIC_PRO_FEATURES,
                            ...(prev.clinic_pro_features || {}),
                            [feat.key]: !isOn
                          }
                        }))
                      }
                      className="px-3.5 py-2.5 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs font-black text-gray-800 dark:text-gray-100 flex items-center gap-1.5 min-w-0">
                        <span className="truncate">{feat.label}</span>
                        <InfoTip title={feat.label} text={feat.tip} />
                      </span>
                      <ToggleSwitch
                        checked={isOn}
                        onChange={(nextVal) =>
                          setCarePayConfig((prev) => ({
                            ...prev,
                            clinic_pro_features: {
                              ...DEFAULT_CLINIC_PRO_FEATURES,
                              ...(prev.clinic_pro_features || {}),
                              [feat.key]: nextVal
                            }
                          }))
                        }
                        color={feat.color}
                        size="sm"
                      />
                    </div>
                  )
                })}
              </div>

              {/* Numeric Feature Controls: Pro Reduced Commission & Free Monthly Quota */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                {(() => {
                  const featObj = { ...DEFAULT_CLINIC_PRO_FEATURES, ...(carePayConfig.clinic_pro_features || {}) }
                  return (
                    <>
                      <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <ToggleSwitch
                            checked={featObj.pro_reduced_commission_enabled}
                            onChange={(nextVal) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                clinic_pro_features: {
                                  ...DEFAULT_CLINIC_PRO_FEATURES,
                                  ...(prev.clinic_pro_features || {}),
                                  pro_reduced_commission_enabled: nextVal
                                }
                              }))
                            }
                            color="purple"
                            size="sm"
                          />
                          <span className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                            <span>Pro Commission Rate</span>
                            <InfoTip
                              title="Reduced Commission for Pro"
                              text={`Active Clinic Pro doctors pay this lower commission % instead of your ${globalPctNum}% standard global cut (unless a manual per-doctor rate is set).`}
                            />
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="90"
                            step="0.5"
                            disabled={!featObj.pro_reduced_commission_enabled}
                            value={featObj.pro_commission_pct}
                            onChange={(e) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                clinic_pro_features: {
                                  ...DEFAULT_CLINIC_PRO_FEATURES,
                                  ...(prev.clinic_pro_features || {}),
                                  pro_commission_pct: e.target.value
                                }
                              }))
                            }
                            className="w-16 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/15 font-mono font-black text-xs text-center text-gray-900 dark:text-white disabled:opacity-40"
                          />
                          <span className="text-xs font-black text-purple-500">%</span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <ToggleSwitch
                            checked={featObj.free_tier_quota_enabled}
                            onChange={(nextVal) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                clinic_pro_features: {
                                  ...DEFAULT_CLINIC_PRO_FEATURES,
                                  ...(prev.clinic_pro_features || {}),
                                  free_tier_quota_enabled: nextVal
                                }
                              }))
                            }
                            color="emerald"
                            size="sm"
                          />
                          <span className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                            <span>Free Monthly Booking Quota</span>
                            <InfoTip
                              title="Monthly Cap vs Unlimited Pro"
                              text="Caps free doctors at X bookings per month. Clinic Pro doctors enjoy unlimited bookings every month."
                            />
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="1"
                            step="1"
                            disabled={!featObj.free_tier_quota_enabled}
                            value={featObj.free_tier_monthly_limit}
                            onChange={(e) =>
                              setCarePayConfig((prev) => ({
                                ...prev,
                                clinic_pro_features: {
                                  ...DEFAULT_CLINIC_PRO_FEATURES,
                                  ...(prev.clinic_pro_features || {}),
                                  free_tier_monthly_limit: e.target.value
                                }
                              }))
                            }
                            className="w-16 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/15 font-mono font-black text-xs text-center text-gray-900 dark:text-white disabled:opacity-40"
                          />
                          <span className="text-[11px] font-bold text-gray-400">/mo</span>
                        </div>
                      </div>
                    </>
                  )
                })()}
              </div>
            </div>
          </div>

          {/* SECTION 4: PAYOUT OVERVIEW & DOCTOR BALANCES */}
          <div className="flex items-center gap-2.5 pt-2">
            <span className="w-6 h-6 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-black inline-flex items-center justify-center">
              04
            </span>
            <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white">
              Payout Summary &amp; Doctor Balances
            </h3>
            <InfoTip
              title="Earnings & Settlements Summary"
              text="Shows completed unpaid balances due to doctors, settled payouts, total online collections, and your platform commission earned. Click any doctor below to review visits, override commission, or settle via UTR."
            />
          </div>

          {/* KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/[0.07]">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                  <Clock size={20} />
                </div>
                {stats.inEscrowActive > 0 && (
                  <span className="text-[11px] font-black px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 flex items-center gap-1">
                    <Lock size={10} /> ₹{stats.inEscrowActive.toLocaleString('en-IN')} Upcoming
                  </span>
                )}
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Ready to Pay Doctors</p>
              <p className="text-2xl sm:text-3xl font-black text-amber-500 mt-1">
                ₹{stats.unpaidNet.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Upcoming visits balance: ₹{stats.inEscrowActive.toLocaleString('en-IN')}
              </p>
            </div>

            <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/[0.07]">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mb-3">
                <CheckCircle2 size={20} />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Settled to Doctors</p>
              <p className="text-2xl sm:text-3xl font-black text-emerald-500 mt-1">
                ₹{stats.settledNet.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Transferred via UPI / Bank UTR
              </p>
            </div>

            <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/[0.07]">
              <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-500 flex items-center justify-center mb-3">
                <TrendingUp size={20} />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Completed Online Gross</p>
              <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1">
                ₹{stats.totalOnlineGross.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Collected in Platform Account
              </p>
            </div>

            <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/[0.07]">
              <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center mb-3">
                <DollarSign size={20} />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">Your Commission Earned</p>
              <p className="text-2xl sm:text-3xl font-black text-purple-500 mt-1">
                ₹{stats.totalCommission.toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                Default rate: {globalPctNum}%
              </p>
            </div>
          </div>

          {/* Doctors List */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2 mr-2">
                  <Stethoscope className="w-5 h-5 text-emerald-500" />
                  <span>Doctors &amp; Payout Accounts</span>
                </h3>

                {[
                  { id: 'all', label: `All (${doctors.length})` },
                  { id: 'requests', label: `Requested (${stats.pendingRequestsCount})` },
                  { id: 'due', label: 'With Due Balance' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setListFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      listFilter === tab.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-gray-100 dark:bg-white/10 text-gray-700 dark:text-gray-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative sm:w-72">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search doctor, reg no, city..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/15 text-xs font-semibold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            {loading ? (
              <p className="py-12 text-center text-sm text-gray-400 font-semibold">Loading practitioner ledgers...</p>
            ) : filteredDoctors.length === 0 ? (
              <p className="py-12 text-center text-sm text-gray-400 font-semibold">No matching practitioners found.</p>
            ) : (
              <div className="space-y-3">
                {filteredDoctors.map((doc) => {
                  const acct = doc.payoutAccount
                  const hasCustomComm = doc.commission_pct != null
                  const effectiveComm = hasCustomComm ? Number(doc.commission_pct) : globalPctNum
                  const req = doc.pendingRequest

                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => openDoctorDrawer(doc)}
                      className={`w-full text-left p-4 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-all cursor-pointer group ${
                        req
                          ? 'bg-amber-50/70 dark:bg-amber-500/[0.08] border-amber-500/40 hover:border-amber-500'
                          : 'bg-gray-50 dark:bg-[#22242b] hover:bg-emerald-50/60 dark:hover:bg-emerald-500/[0.08] border-gray-200/80 dark:border-white/10 hover:border-emerald-500/40'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-black flex items-center justify-center shrink-0">
                          {(doc.full_name || 'D').replace(/^Dr\.?\s*/i, '').charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-black text-gray-900 dark:text-white">{doc.full_name}</span>
                            <span className="text-[11px] font-mono text-gray-500 dark:text-gray-400">
                              Reg: {doc.council_registration_number}
                            </span>
                            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                              hasCustomComm
                                ? 'bg-purple-500/15 text-purple-700 dark:text-purple-300'
                                : 'bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-gray-200'
                            }`}>
                              {hasCustomComm ? `Custom Cut: ${effectiveComm}%` : `Default Cut: ${effectiveComm}%`}
                            </span>
                            {req && (
                              <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-500 text-white flex items-center gap-1">
                                <Bell size={10} /> Requested ₹{Number(req.requested_amount || 0).toLocaleString('en-IN')}
                              </span>
                            )}
                            {acct ? (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                acct.is_verified
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                              }`}>
                                {acct.is_verified && <BadgeCheck size={11} />}
                                {acct.preferred_method === 'upi' ? `UPI: ${acct.upi_id || 'Set'}` : `Bank: ${maskAccount(acct.account_number)}`}
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-200 dark:bg-white/10 text-gray-600 dark:text-gray-300">
                                No Payout A/C
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                            {doc.city} • {doc.onlineCompletedCount} completed online visits
                            {doc.inEscrow > 0 ? ` • ₹${doc.inEscrow.toLocaleString('en-IN')} in escrow` : ''}
                            {' • '}Settled: ₹{doc.settledNet.toLocaleString('en-IN')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 self-end sm:self-center shrink-0">
                        <div className="text-right">
                          <span className="text-[10px] uppercase font-bold text-gray-400 block">Pending Due</span>
                          <span className={`text-base font-black font-mono ${doc.unpaidNet > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            ₹{doc.unpaidNet.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <ChevronRight size={18} className="text-gray-400 group-hover:text-emerald-500" />
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </>
      )}

      {/* Withdrawal Requests Queue Tab */}
      {activeViewTab === 'requests' && (
        <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Bell className="w-5 h-5 text-amber-500" />
                <span>Doctor Withdrawal Requests Queue ({allRequests.length})</span>
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Review requests submitted by doctors once they hit your withdrawal threshold.
              </p>
            </div>
          </div>

          {allRequests.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400 font-semibold">
              No doctor withdrawal requests yet.
            </div>
          ) : (
            <div className="space-y-3">
              {allRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-4 rounded-2xl bg-gray-50 dark:bg-[#22242b] border border-gray-200 dark:border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-black text-gray-900 dark:text-white">
                        {req.doctor?.full_name || 'Doctor'}
                      </span>
                      <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase ${
                        req.status === 'pending'
                          ? 'bg-amber-500 text-white'
                          : req.status === 'settled'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-rose-600 text-white'
                      }`}>
                        {req.status}
                      </span>
                      <span className="text-xs font-mono text-gray-500 dark:text-gray-400">
                        {req.payout_method?.toUpperCase()} • {req.payout_destination}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Requested: {new Date(req.created_at).toLocaleString('en-IN')} • {req.appointment_ids?.length || 0} visit(s)
                      {req.doctor_note ? ` • Note: "${req.doctor_note}"` : ''}
                      {req.admin_note ? ` • Admin: "${req.admin_note}"` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-lg font-black font-mono text-gray-900 dark:text-white">
                      ₹{Number(req.requested_amount || 0).toLocaleString('en-IN')}
                    </span>
                    {req.doctor && (
                      <button
                        type="button"
                        onClick={() => openDoctorDrawer(req.doctor)}
                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                      >
                        {req.status === 'pending' ? 'Review & Settle' : 'View Ledger'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Global UTR Settlement Audit Ledger Tab */}
      {activeViewTab === 'ledger' && (
        <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                <Receipt className="w-5 h-5 text-purple-500" />
                <span>All Completed Doctor Payout Settlements ({allSettlements.length})</span>
              </h3>
              <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                Immutable audit log of every UTR transfer settled from OzoCare Platform to doctors.
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportLedgerCsv}
              className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-white/10 hover:bg-gray-200 dark:hover:bg-white/15 text-gray-800 dark:text-white text-xs font-black flex items-center gap-1.5 cursor-pointer self-start sm:self-center"
            >
              <Download size={14} /> Export CSV
            </button>
          </div>

          {allSettlements.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400 font-semibold">
              No payouts settled yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Doctor</th>
                    <th className="py-3 pr-4">Method &amp; A/C</th>
                    <th className="py-3 pr-4">UTR Reference</th>
                    <th className="py-3 pr-4 text-right">Gross</th>
                    <th className="py-3 pr-4 text-right">Commission</th>
                    <th className="py-3 text-right">Net Paid</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {allSettlements.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                        {new Date(s.created_at).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 font-bold text-gray-900 dark:text-white">
                        {s.doctor?.full_name || 'Doctor'}
                        <span className="block text-[11px] font-normal text-gray-400">
                          {s.appointment_ids?.length || 0} visits
                        </span>
                      </td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300 font-mono text-xs">
                        {s.payout_method?.toUpperCase()} • {s.payout_destination}
                      </td>
                      <td className="py-3 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {s.utr_reference}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono text-gray-700 dark:text-gray-300">
                        ₹{Number(s.gross_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-bold text-purple-600 dark:text-purple-400">
                        ₹{Number(s.commission_amount || 0).toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 text-right font-mono font-black text-gray-900 dark:text-white">
                        ₹{Number(s.net_payout_amount || 0).toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {activeViewTab === 'subscriptions' && (
        <div className="space-y-6">
          {/* Active Reception Desk Subscribers */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
                  <Phone size={18} className="text-teal-500" />
                  <span>Active Reception Desk Subscribers</span>
                </h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                  Doctors with an active subscription unlocking direct Call Clinic &amp; WhatsApp buttons on their public profile.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-black bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                ₹{subRevenueStats.totalRevenue.toLocaleString('en-IN')} Total Earned ({subRevenueStats.paidCount} Paid Orders)
              </span>
            </div>

            {doctors.filter((d) => hasActiveReceptionSubscription(d)).length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400">
                No doctors currently hold an active Reception Desk subscription.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      <th className="pb-3 pr-4">Doctor</th>
                      <th className="pb-3 pr-4">Plan</th>
                      <th className="pb-3 pr-4">Profile Visibility</th>
                      <th className="pb-3 pr-4">Days Left</th>
                      <th className="pb-3">Expires On</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                    {doctors
                      .filter((d) => hasActiveReceptionSubscription(d))
                      .sort((a, b) => new Date(a.reception_desk_expires_at) - new Date(b.reception_desk_expires_at))
                      .map((doc) => (
                        <tr key={doc.id}>
                          <td className="py-3 pr-4 font-bold text-gray-900 dark:text-white">
                            {doc.full_name}
                            <span className="block text-[11px] font-mono text-gray-400">
                              {doc.phone || 'No Phone'} • {doc.city}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase bg-teal-500/15 text-teal-700 dark:text-teal-300">
                              {doc.reception_desk_plan_id || 'active'}
                            </span>
                          </td>
                          <td className="py-3 pr-4">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${
                              doc.show_reception_contact
                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            }`}>
                              {doc.show_reception_contact ? 'Visible on Profile' : 'Hidden by Doctor'}
                            </span>
                          </td>
                          <td className="py-3 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                            {getReceptionDaysRemaining(doc.reception_desk_expires_at)} days
                          </td>
                          <td className="py-3 text-gray-600 dark:text-gray-300 font-semibold">
                            {new Date(doc.reception_desk_expires_at).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Complete Subscription Payment & Admin Grant Ledger */}
          <div className="bg-white dark:bg-[#1a1a1a] rounded-3xl border border-gray-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
            <h3 className="text-lg font-black text-gray-900 dark:text-white flex items-center gap-2">
              <Receipt size={18} className="text-purple-500" />
              <span>Subscription Payments &amp; Admin Grant Audit Ledger ({allSubscriptions.length})</span>
            </h3>

            {allSubscriptions.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400">No subscription transactions or admin grants recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-gray-200 dark:border-white/10 text-[11px] uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      <th className="pb-3 pr-4">Date</th>
                      <th className="pb-3 pr-4">Doctor</th>
                      <th className="pb-3 pr-4">Plan</th>
                      <th className="pb-3 pr-4">Gateway</th>
                      <th className="pb-3 pr-4">Ref / Payment ID</th>
                      <th className="pb-3 pr-4">Status</th>
                      <th className="pb-3 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                    {allSubscriptions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-3 pr-4 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          {new Date(sub.paid_at || sub.created_at).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric'
                          })}
                        </td>
                        <td className="py-3 pr-4 font-bold text-gray-900 dark:text-white">
                          {sub.doctor?.full_name || 'Doctor'}
                        </td>
                        <td className="py-3 pr-4 text-gray-700 dark:text-gray-300 font-semibold">
                          {sub.plan_name} ({sub.duration_days}d)
                        </td>
                        <td className="py-3 pr-4 font-mono text-[11px] uppercase text-gray-500 dark:text-gray-400">
                          {sub.gateway}
                        </td>
                        <td className="py-3 pr-4 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                          {sub.payment_id || sub.payment_order_id || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                            sub.payment_status === 'paid'
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                              : sub.payment_status === 'failed'
                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          }`}>
                            {sub.payment_status}
                          </span>
                        </td>
                        <td className="py-3 text-right font-mono font-black text-gray-900 dark:text-white">
                          {Number(sub.amount) > 0 ? `₹${Number(sub.amount).toLocaleString('en-IN')}` : '₹0 (Grant)'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Settlement & Per-Doctor Commission Drawer */}
      {isDrawerOpen && selectedDoctor && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
          onClick={() => setIsDrawerOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-white dark:bg-[#14161b] h-full overflow-y-auto p-6 space-y-6 shadow-2xl border-l border-gray-200 dark:border-white/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-white/10">
              <div>
                <h3 className="text-lg font-black text-gray-900 dark:text-white">
                  {selectedDoctor.full_name} — Commission &amp; Payouts
                </h3>
                <p className="text-xs font-mono text-gray-400">
                  Reg: {selectedDoctor.council_registration_number} • {selectedDoctor.city}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {loadingDrawer ? (
              <p className="py-12 text-center text-sm text-gray-400">Loading appointments &amp; bank details...</p>
            ) : (
              <>
                {/* Pending Withdrawal Request Banner (if doctor requested payout) */}
                {doctorPendingRequest && (
                  <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/40 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                        <Bell size={14} /> Doctor Withdrawal Request Pending
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRejectRequest(doctorPendingRequest.id)}
                        className="text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
                      >
                        Reject Request
                      </button>
                    </div>
                    <p className="text-sm font-black text-gray-900 dark:text-white">
                      Requested: ₹{Number(doctorPendingRequest.requested_amount || 0).toLocaleString('en-IN')} →{' '}
                      <span className="font-mono text-emerald-700 dark:text-emerald-300">
                        {doctorPendingRequest.payout_destination}
                      </span>
                    </p>
                    <p className="text-xs text-gray-600 dark:text-gray-300">
                      Requested on {new Date(doctorPendingRequest.created_at).toLocaleString('en-IN')} • {doctorPendingRequest.appointment_ids?.length || 0} visits
                      {doctorPendingRequest.doctor_note ? ` • Note: "${doctorPendingRequest.doctor_note}"` : ''}
                    </p>
                  </div>
                )}

                {/* Per-Doctor Commission Override Box */}
                <div className="p-4 rounded-2xl bg-purple-50/70 dark:bg-purple-500/[0.08] border border-purple-500/25 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <span className="text-xs font-black uppercase tracking-wider text-purple-700 dark:text-purple-300 flex items-center gap-1.5">
                        <Sliders size={13} /> Commission Rate for {selectedDoctor.full_name}
                      </span>
                      <p className="text-[11px] text-gray-600 dark:text-gray-300 mt-0.5">
                        {selectedDoctor.commission_pct != null
                          ? `Custom rate active (${selectedDoctor.commission_pct}%). Doctor receives ${(100 - Number(selectedDoctor.commission_pct)).toFixed(1).replace(/\.0$/, '')}%.`
                          : `Using Global Default (${globalPctNum}%). Adjust below anytime.`}
                      </p>
                    </div>
                    {selectedDoctor.commission_pct != null && (
                      <button
                        type="button"
                        disabled={savingDocComm}
                        onClick={() => handleSaveDoctorCommission(null)}
                        className="px-2.5 py-1 rounded-lg bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 text-[11px] font-bold text-gray-700 dark:text-gray-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw size={11} /> Reset to Global ({globalPctNum}%)
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setDocCommInput(String(clampPct(activeDocCommPct - 1, 90)))}
                      className="p-2 rounded-xl bg-white dark:bg-black/40 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <input
                      type="number"
                      min="0"
                      max="90"
                      step="0.5"
                      placeholder={`Global (${globalPctNum}%)`}
                      value={docCommInput}
                      onChange={(e) => setDocCommInput(e.target.value)}
                      className="w-28 px-3 py-2 rounded-xl bg-white dark:bg-black/40 border border-purple-300 dark:border-purple-500/40 font-mono font-black text-sm text-gray-900 dark:text-white text-center outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDocCommInput(String(clampPct(activeDocCommPct + 1, 90)))}
                      className="p-2 rounded-xl bg-white dark:bg-black/40 border border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-200 cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                    <div className="flex-1 min-w-[120px]">
                      <CommissionSlider
                        value={Math.min(50, activeDocCommPct)}
                        max={50}
                        onChange={(val) => setDocCommInput(String(val))}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingDocComm}
                      onClick={() => handleSaveDoctorCommission(docCommInput)}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      {savingDocComm ? 'Saving...' : 'Apply Rate'}
                    </button>
                  </div>

                  <div
                    onClick={() => setApplyToUnpaidVisits((v) => !v)}
                    className="flex items-center justify-between gap-3 text-xs text-gray-700 dark:text-gray-300 cursor-pointer"
                  >
                    <span>Also recalculate existing unpaid visits with this commission %</span>
                    <ToggleSwitch
                      checked={applyToUnpaidVisits}
                      onChange={setApplyToUnpaidVisits}
                      color="purple"
                      size="sm"
                    />
                  </div>
                </div>

                {/* Bank / UPI Destination Card with Verification Control */}
                <div className="p-4 rounded-2xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                      <Landmark size={13} className="text-emerald-500" /> Doctor Payout Destination
                    </span>
                    {payoutAccount && (
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-black inline-flex items-center gap-1 ${
                          payoutAccount.is_verified
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}>
                          {payoutAccount.is_verified ? <BadgeCheck size={11} /> : <ShieldAlert size={11} />}
                          {payoutAccount.is_verified ? 'Verified Account' : 'Unverified Account'}
                        </span>
                        <button
                          type="button"
                          disabled={verifyingAccount}
                          onClick={() => handleVerifyDoctorAccount(!payoutAccount.is_verified)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-black cursor-pointer disabled:opacity-50 ${
                            payoutAccount.is_verified
                              ? 'bg-gray-200 dark:bg-white/10 text-gray-700 dark:text-gray-200'
                              : 'bg-emerald-600 text-white'
                          }`}
                        >
                          {verifyingAccount
                            ? '...'
                            : payoutAccount.is_verified
                              ? 'Revoke Verification'
                              : 'Verify Bank / UPI'}
                        </button>
                      </div>
                    )}
                  </div>
                  {payoutAccount ? (
                    <div className="text-sm space-y-1">
                      <p className="font-bold text-gray-900 dark:text-white">
                        {payoutAccount.account_holder_name || selectedDoctor.full_name} ({payoutAccount.preferred_method?.toUpperCase()})
                      </p>
                      {payoutAccount.upi_id && (
                        <p className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                          UPI: {payoutAccount.upi_id}
                        </p>
                      )}
                      {payoutAccount.account_number && (
                        <p className="font-mono text-gray-600 dark:text-gray-300 text-xs">
                          {payoutAccount.bank_name} • A/C: {payoutAccount.account_number} • IFSC: {payoutAccount.ifsc_code}
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      Doctor has not configured UPI / Bank details in Doctor Portal yet.
                    </p>
                  )}
                </div>

                {/* Unpaid Online Appointments */}
                <form onSubmit={handleSettlePayout} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                      <CreditCard size={15} className="text-emerald-500" />
                      <span>Eligible Unpaid Online Visits ({unpaidAptsInDrawer.length})</span>
                    </h4>
                    {unpaidAptsInDrawer.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedAptIds(
                            selectedAptIds.length === unpaidAptsInDrawer.length
                              ? []
                              : unpaidAptsInDrawer.map((a) => a.id)
                          )
                        }
                        className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        {selectedAptIds.length === unpaidAptsInDrawer.length ? 'Deselect All' : 'Select All'}
                      </button>
                    )}
                  </div>

                  {unpaidAptsInDrawer.length === 0 ? (
                    <div className="p-6 text-center rounded-2xl bg-gray-50 dark:bg-white/[0.02] border border-dashed border-gray-200 dark:border-white/10 text-xs text-gray-400 font-semibold">
                      No unpaid online-settled consultations pending for this doctor.
                    </div>
                  ) : (
                    <>
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {unpaidAptsInDrawer.map((apt) => {
                          const checked = selectedAptIds.includes(apt.id)
                          const gross = Number(apt.fee_amount ?? apt.consultation_fee ?? 0)
                          const comm = Number(apt.platform_commission_amount ?? 0)
                          const net = Number(apt.doctor_net_amount ?? Math.max(0, gross - comm))
                          const visitPct = gross > 0 ? Math.round((comm / gross) * 1000) / 10 : 0
                          const isEditingThis = editingAptId === apt.id

                          return (
                            <div
                              key={apt.id}
                              className={`p-3 rounded-xl border text-xs space-y-2 ${
                                checked
                                  ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-500/40'
                                  : 'bg-gray-50 dark:bg-white/5 border-gray-200 dark:border-white/10'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedAptIds((prev) =>
                                        checked ? prev.filter((id) => id !== apt.id) : [...prev, apt.id]
                                      )
                                    }
                                    className="w-4 h-4 rounded text-emerald-600 shrink-0"
                                  />
                                  <div className="min-w-0">
                                    <p className="font-bold text-gray-900 dark:text-white truncate">
                                      Token #{apt.token_number} • {apt.patient_name}
                                    </p>
                                    <p className="text-[11px] text-gray-500 font-mono truncate">
                                      {apt.appointment_date} • {apt.payment_id || apt.payment_gateway}
                                    </p>
                                  </div>
                                </label>
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="text-right">
                                    <span className="font-black text-gray-900 dark:text-white">₹{net}</span>
                                    <span className="block text-[10px] text-gray-400">
                                      Gross ₹{gross} • Cut ₹{comm} ({visitPct}%)
                                    </span>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingAptId(isEditingThis ? null : apt.id)
                                      setEditingAptPct(String(visitPct))
                                    }}
                                    className="p-1.5 rounded-lg bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 text-gray-500 hover:text-purple-600 cursor-pointer"
                                    title="Adjust commission % for this visit"
                                  >
                                    <Edit2 size={12} />
                                  </button>
                                </div>
                              </div>

                              {isEditingThis && (
                                <div className="flex items-center gap-2 pt-2 border-t border-gray-200/70 dark:border-white/10">
                                  <span className="text-[11px] font-bold text-purple-600 dark:text-purple-400">
                                    Adjust Visit Commission %:
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    max="90"
                                    step="0.5"
                                    value={editingAptPct}
                                    onChange={(e) => setEditingAptPct(e.target.value)}
                                    className="w-20 px-2 py-1 rounded-lg bg-white dark:bg-black/40 border border-purple-300 dark:border-purple-500/30 font-mono font-bold text-gray-900 dark:text-white"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingAptPct}
                                    onClick={() => handleSaveSingleVisitCommission(apt.id)}
                                    className="px-3 py-1 rounded-lg bg-purple-600 text-white font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    {savingAptPct ? '...' : 'Update Split'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>

                      <div className="p-4 rounded-2xl bg-emerald-50/60 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/25 space-y-3">
                        <div className="space-y-1 text-xs">
                          <div className="flex justify-between text-gray-600 dark:text-gray-300">
                            <span>Selected Gross ({selectedAptIds.length} visits):</span>
                            <span className="font-mono font-bold">₹{selectedGrossTotal.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex justify-between text-purple-600 dark:text-purple-400">
                            <span>Your Platform Commission Kept:</span>
                            <span className="font-mono font-bold">− ₹{selectedCommTotal.toLocaleString('en-IN')}</span>
                          </div>
                          <div className="flex items-center justify-between text-sm pt-1 border-t border-emerald-500/20">
                            <span className="font-bold text-gray-700 dark:text-gray-200">
                              Net Transfer to Doctor:
                            </span>
                            <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">
                              ₹{selectedTotal.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <input
                          type="text"
                          required
                          placeholder="Enter UTR / UPI / IMPS Reference Number *"
                          value={utrRef}
                          onChange={(e) => setUtrRef(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-black/40 border border-gray-200 dark:border-white/10 text-xs font-mono font-bold text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          placeholder="Settlement note (optional)"
                          value={payoutNotes}
                          onChange={(e) => setPayoutNotes(e.target.value)}
                          className="w-full px-3.5 py-2 rounded-xl bg-white dark:bg-black/40 border border-gray-200 dark:border-white/10 text-xs font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
                        />

                        <button
                          type="submit"
                          disabled={submittingPayout || selectedAptIds.length === 0}
                          className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center justify-center gap-2 shadow-md disabled:opacity-50 cursor-pointer"
                        >
                          <ShieldCheck size={15} />
                          <span>{submittingPayout ? 'Recording Settlement...' : `Mark Settled & Record UTR (₹${selectedTotal.toLocaleString('en-IN')})`}</span>
                        </button>
                      </div>
                    </>
                  )}
                </form>

                {/* Settlement History */}
                <div className="space-y-3 pt-2 border-t border-gray-200 dark:border-white/10">
                  <h4 className="text-sm font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                    <Receipt size={15} className="text-purple-500" />
                    <span>Settlement History ({doctorPayouts.length})</span>
                  </h4>
                  {doctorPayouts.length === 0 ? (
                    <p className="text-xs text-gray-400">No settlements recorded yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {doctorPayouts.map((p) => (
                        <div key={p.id} className="p-3 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200/70 dark:border-white/10 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              UTR: {p.utr_reference}
                            </p>
                            <p className="text-gray-500 text-[11px]">
                              {new Date(p.created_at).toLocaleString('en-IN')} • {p.appointment_ids?.length || 0} visits • {p.payout_destination}
                            </p>
                          </div>
                          <div className="text-right">
                            <span className="font-black text-sm text-gray-900 dark:text-white">
                              ₹{Number(p.net_payout_amount || 0).toLocaleString('en-IN')}
                            </span>
                            {p.commission_amount > 0 && (
                              <span className="block text-[10px] text-purple-500">
                                Cut ₹{p.commission_amount}
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
