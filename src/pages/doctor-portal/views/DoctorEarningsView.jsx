import React, { useEffect, useMemo, useState } from 'react'
import {
  IndianRupee,
  TrendingUp,
  CheckCircle2,
  Clock,
  Calendar,
  Sliders,
  Landmark,
  Wallet,
  ShieldCheck,
  Edit2,
  Save,
  Receipt,
  Send,
  Download,
  XCircle,
  X
} from 'lucide-react'
import PortalSelect from '../components/PortalSelect'
import { getTodayISTDate } from '../../../utils/doctorSchedule'
import toast from 'react-hot-toast'

const maskAccountNumber = (num = '') => {
  const s = String(num || '').trim()
  if (s.length <= 4) return s
  return `${'•'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`
}

const getDateNDaysAgoIST = (days) => {
  const base = new Date(`${getTodayISTDate()}T00:00:00+05:30`)
  base.setDate(base.getDate() - days)
  return base.toISOString().slice(0, 10)
}

const PERIOD_OPTIONS = [
  { id: 'today', label: 'Today' },
  { id: '7d', label: '7 Days' },
  { id: 'month', label: 'This Month' },
  { id: 'all', label: 'Lifetime' }
]

export default function DoctorEarningsView({
  doctor,
  allowClinic = true,
  appointments = [],
  payoutAccount,
  payoutHistory = [],
  payoutRequests = [],
  platformCommissionPct = 5,
  minPayoutThreshold = 500,
  payoutHoldHours = 0,
  requireVerifiedAccount = false,
  onSavePayoutAccount,
  onRequestPayout,
  onMarkClinicCollected,
  onNavigateProfile
}) {
  const [filterPeriod, setFilterPeriod] = useState('all') // 'today' | '7d' | 'month' | 'all'
  const [ledgerTab, setLedgerTab] = useState('consultations') // 'consultations' | 'payouts'
  const [isEditingAccount, setIsEditingAccount] = useState(false)
  const [isSavingAccount, setIsSavingAccount] = useState(false)
  const [showWithdrawForm, setShowWithdrawForm] = useState(false)
  const [isRequestingPayout, setIsRequestingPayout] = useState(false)
  const [payoutRequestNote, setPayoutRequestNote] = useState('')
  const [markingId, setMarkingId] = useState(null)

  const [accountForm, setAccountForm] = useState({
    preferred_method: 'upi',
    account_holder_name: '',
    upi_id: '',
    bank_name: '',
    account_number: '',
    ifsc_code: ''
  })

  useEffect(() => {
    if (payoutAccount) {
      setAccountForm({
        preferred_method: payoutAccount.preferred_method || 'upi',
        account_holder_name: payoutAccount.account_holder_name || '',
        upi_id: payoutAccount.upi_id || '',
        bank_name: payoutAccount.bank_name || '',
        account_number: payoutAccount.account_number || '',
        ifsc_code: payoutAccount.ifsc_code || ''
      })
    } else if (doctor?.full_name) {
      setAccountForm((prev) => ({
        ...prev,
        account_holder_name: prev.account_holder_name || doctor.full_name
      }))
    }
  }, [payoutAccount, doctor?.full_name])

  const getAptFee = (apt) => {
    const raw = apt.consultation_fee ?? apt.fee_amount
    if (raw != null && !Number.isNaN(Number(raw))) return Number(raw)
    const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
    return Number(isTele ? (doctor?.teleconsult_fee || doctor?.consultation_fee || 0) : (doctor?.consultation_fee || 0))
  }

  const getAptDoctorNet = (apt) => {
    const fee = getAptFee(apt)
    const commPct = Number(platformCommissionPct || 0)
    const isOnlineOrder = apt.payment_status === 'paid' || apt.payment_method === 'razorpay' || apt.payment_method === 'cashfree'
    if (apt.payment_status === 'paid') {
      return apt.doctor_net_amount != null
        ? Number(apt.doctor_net_amount)
        : Math.max(0, fee - Math.round((fee * commPct) / 100))
    }
    if (isOnlineOrder) {
      return Math.max(0, fee - Math.round((fee * commPct) / 100))
    }
    return fee
  }

  const todayStr = getTodayISTDate()
  const weekStartStr = getDateNDaysAgoIST(6)
  const monthPrefix = todayStr.slice(0, 7)

  const matchesPeriod = (dateIsoOrYmd) => {
    if (filterPeriod === 'all') return true
    const dateStr = String(dateIsoOrYmd || '').slice(0, 10)
    if (!dateStr) return false
    if (filterPeriod === 'today') return dateStr === todayStr
    if (filterPeriod === '7d') return dateStr >= weekStartStr && dateStr <= todayStr
    if (filterPeriod === 'month') return dateStr.startsWith(monthPrefix)
    return true
  }

  // Lifetime platform balance calculations + selected-period earnings
  const stats = useMemo(() => {
    const activeOrCompleted = appointments.filter((a) => a.status !== 'cancelled')
    const completed = activeOrCompleted.filter((a) => a.status === 'completed')
    const upcoming = activeOrCompleted.filter((a) => a.status === 'booked' || a.status === 'in_consultation')

    let lifetimeEarned = 0
    let periodEarned = 0
    let periodCount = 0
    let periodVideoEarned = 0
    let periodClinicCash = 0

    let unpaidOnlineReady = 0
    let clearingHoldBalance = 0
    let upcomingEscrowBalance = 0
    let settledOnlineLifetime = 0
    let settledPeriod = 0
    let clinicCashCollectedLifetime = 0
    let clinicCashUnmarked = 0

    const holdMs = Math.max(0, Number(payoutHoldHours || 0)) * 3600 * 1000
    const nowMs = Date.now()

    upcoming.forEach((apt) => {
      if (apt.payment_status === 'paid') {
        upcomingEscrowBalance += getAptDoctorNet(apt)
      }
    })

    completed.forEach((apt) => {
      const dateStr = (apt.appointment_date || apt.created_at || '').slice(0, 10)
      const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
      const net = getAptDoctorNet(apt)
      const isPaidOnline = apt.payment_status === 'paid'
      const isClinicCollected = apt.payment_status === 'collected_at_clinic'

      // Count net earned cleanly across online paid + clinic visits
      lifetimeEarned += net

      if (matchesPeriod(dateStr)) {
        periodEarned += net
        periodCount += 1
        if (isTele) periodVideoEarned += net
        else periodClinicCash += net
      }

      if (isPaidOnline) {
        if (apt.payout_status === 'settled') {
          settledOnlineLifetime += net
        } else {
          const paidAnchor = apt.paid_at || apt.updated_at || apt.created_at
          const paidMs = paidAnchor ? new Date(paidAnchor).getTime() : 0
          const isMatured = holdMs === 0 || (paidMs > 0 && nowMs - paidMs >= holdMs)
          if (isMatured) {
            unpaidOnlineReady += net
          } else {
            clearingHoldBalance += net
          }
        }
      } else if (isClinicCollected) {
        clinicCashCollectedLifetime += net
      } else {
        clinicCashUnmarked += net
      }
    })

    const filteredPayouts = (payoutHistory || []).filter((p) => matchesPeriod(p.created_at))
    settledPeriod = filteredPayouts.reduce((sum, p) => sum + Number(p.net_payout_amount || 0), 0)

    const totalPlatformOwed = unpaidOnlineReady + clearingHoldBalance + upcomingEscrowBalance
    const totalReceivedLifetime = settledOnlineLifetime + (allowClinic ? clinicCashCollectedLifetime : 0)
    const periodReceived = settledPeriod + (allowClinic ? periodClinicCash : 0)

    return {
      completed,
      filteredPayouts,
      lifetimeEarned,
      periodEarned,
      periodCount,
      periodVideoEarned,
      periodClinicCash,
      unpaidOnlineReady,
      clearingHoldBalance,
      upcomingEscrowBalance,
      totalPlatformOwed,
      settledOnlineLifetime,
      settledPeriod,
      totalReceivedLifetime,
      periodReceived,
      clinicCashCollectedLifetime,
      clinicCashUnmarked
    }
  }, [appointments, payoutHistory, filterPeriod, doctor, todayStr, weekStartStr, monthPrefix, payoutHoldHours, allowClinic])

  const ledgerItems = useMemo(() => {
    return stats.completed.filter((apt) => matchesPeriod(apt.appointment_date || apt.created_at))
  }, [stats.completed, filterPeriod, todayStr, weekStartStr, monthPrefix])

  const handleSaveAccount = async (e) => {
    e.preventDefault()
    if (!onSavePayoutAccount) return
    if (accountForm.preferred_method === 'upi') {
      const upi = String(accountForm.upi_id || '').trim()
      if (!/^[\w.-]{2,}@[a-zA-Z0-9.-]{2,}$/.test(upi)) {
        toast.error('Please enter a valid UPI ID (e.g. name@oksbi)')
        return
      }
    } else {
      const ac = String(accountForm.account_number || '').replace(/\s+/g, '')
      const ifsc = String(accountForm.ifsc_code || '').trim().toUpperCase()
      if (!/^\d{6,18}$/.test(ac)) {
        toast.error('Please enter a valid bank account number (6–18 digits)')
        return
      }
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
        toast.error('Please enter a valid 11-character IFSC code (e.g. SBIN0001234)')
        return
      }
    }
    setIsSavingAccount(true)
    const ok = await onSavePayoutAccount(accountForm)
    setIsSavingAccount(false)
    if (ok) setIsEditingAccount(false)
  }

  const handleExportCsv = () => {
    const header = ['Token', 'Patient', 'Date', 'Mode', 'Payment Status', 'Gross Fee', 'Platform Fee', 'Your Net', 'Payout Status', 'UTR Reference']
    const rows = ledgerItems.map((apt) => {
      const fee = getAptFee(apt)
      const isOnlinePaid = apt.payment_status === 'paid'
      const comm = isOnlinePaid ? Number(apt.platform_commission_amount || 0) : 0
      const net = getAptDoctorNet(apt)
      return [
        `#${apt.token_number || '-'}`,
        `"${String(apt.patient_name || '').replace(/"/g, '""')}"`,
        apt.appointment_date || (apt.created_at || '').slice(0, 10),
        (apt.consultation_type || apt.consultation_mode || 'clinic_visit'),
        apt.payment_status || 'pay_at_clinic',
        fee,
        comm,
        net,
        apt.payout_status || 'n/a',
        apt.payout_reference || ''
      ].join(',')
    })
    const csv = [header.join(','), ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ozocare-earnings-${filterPeriod}-${todayStr}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('Statement downloaded!')
  }

  const handleMarkCollected = async (aptId) => {
    if (!onMarkClinicCollected) return
    setMarkingId(aptId)
    await onMarkClinicCollected(aptId)
    setMarkingId(null)
  }

  const pendingPayoutReq = useMemo(
    () => (payoutRequests || []).find((r) => r.status === 'pending') || null,
    [payoutRequests]
  )

  const handleRequestWithdrawal = async () => {
    if (!onRequestPayout) return
    setIsRequestingPayout(true)
    const ok = await onRequestPayout(payoutRequestNote)
    setIsRequestingPayout(false)
    if (ok) {
      setPayoutRequestNote('')
      setShowWithdrawForm(false)
    }
  }

  const thresholdAmt = Math.max(0, Number(minPayoutThreshold ?? 500))
  const hasConfiguredAccount = !!(
    (payoutAccount?.preferred_method === 'upi' && payoutAccount?.upi_id) ||
    (payoutAccount?.preferred_method === 'bank_transfer' && payoutAccount?.account_number && payoutAccount?.ifsc_code) ||
    payoutAccount?.upi_id ||
    payoutAccount?.account_number
  )
  const needsAdminVerification = requireVerifiedAccount && hasConfiguredAccount && !payoutAccount?.is_verified
  const canRequestPayout =
    !pendingPayoutReq &&
    !needsAdminVerification &&
    stats.unpaidOnlineReady > 0 &&
    stats.unpaidOnlineReady >= thresholdAmt &&
    hasConfiguredAccount

  const doctorSharePct = (100 - Number(platformCommissionPct || 0)).toFixed(1).replace(/\.0$/, '')
  const rawVideoFee = Number(doctor?.teleconsult_fee || doctor?.consultation_fee || 0)
  const netVideoFee = Math.max(0, rawVideoFee - Math.round((rawVideoFee * Number(platformCommissionPct || 0)) / 100))
  const activePeriodLabel = PERIOD_OPTIONS.find((p) => p.id === filterPeriod)?.label || 'Lifetime'

  return (
    <div className="space-y-5">
      {/* Top Minimal Control Bar: Net Per-Visit Pill + Time Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
          <span className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#141416] border border-gray-200 dark:border-white/10 text-gray-800 dark:text-gray-200">
            Your Net / Video Consult: <strong className="text-emerald-600 dark:text-emerald-400">₹{netVideoFee.toLocaleString('en-IN')}</strong>
            {allowClinic && (
              <> • Clinic: <strong>₹{Number(doctor?.consultation_fee ?? 0).toLocaleString('en-IN')}</strong></>
            )}
            {' • '}Share: <strong>{doctorSharePct}%</strong>
          </span>
          <button
            type="button"
            onClick={onNavigateProfile}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#141416] border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-700 dark:text-gray-200 font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sliders size={12} /> Edit Fee
          </button>
        </div>

        {/* Period Filter (Controls KPI Cards & Ledger) */}
        <div className="inline-flex p-1 rounded-xl bg-white dark:bg-[#141416] border border-gray-200 dark:border-white/10 self-start sm:self-auto">
          {PERIOD_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setFilterPeriod(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-black transition-all cursor-pointer ${
                filterPeriod === p.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Minimal 3-Card Hero Summary: Kitna Kamaya | Kitna Aaya | Platform Se Kitna Lena Hai */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* 1. Total Earned (Filtered) */}
        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-gray-400">
              Earned ({activePeriodLabel})
            </span>
            <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center">
              <TrendingUp size={18} />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-gray-900 dark:text-white">
              ₹{stats.periodEarned.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-medium">
              {stats.periodCount} completed {stats.periodCount === 1 ? 'visit' : 'visits'}
              {filterPeriod !== 'all' && ` • Lifetime: ₹${stats.lifetimeEarned.toLocaleString('en-IN')}`}
            </p>
          </div>
        </div>

        {/* 2. Received / Settled */}
        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/10 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-gray-400">
              Received ({filterPeriod === 'all' ? 'Lifetime' : activePeriodLabel})
            </span>
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-500 flex items-center justify-center">
              <CheckCircle2 size={18} />
            </div>
          </div>
          <div>
            <p className="text-3xl font-black text-gray-900 dark:text-white">
              ₹{(filterPeriod === 'all' ? stats.totalReceivedLifetime : stats.periodReceived).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 font-medium">
              {payoutHistory.length > 0
                ? `${payoutHistory.length} bank/UPI payout(s) settled`
                : allowClinic && stats.clinicCashCollectedLifetime > 0
                  ? `₹${stats.clinicCashCollectedLifetime.toLocaleString('en-IN')} clinic cash collected`
                  : 'No settlements received yet'}
            </p>
          </div>
        </div>

        {/* 3. Due From Platform (Lena Baki Hai) */}
        <div className="bg-gradient-to-br from-emerald-500/[0.08] to-teal-500/[0.03] dark:from-emerald-950/50 dark:to-[#141416] p-5 rounded-2xl border border-emerald-500/35 shadow-xs flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
              Due from OzoCare
            </span>
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Wallet size={18} />
            </div>
          </div>

          <div>
            <p className="text-3xl font-black text-gray-900 dark:text-white">
              ₹{stats.totalPlatformOwed.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-300 mt-1 font-medium">
              Ready: <strong>₹{stats.unpaidOnlineReady.toLocaleString('en-IN')}</strong>
              {stats.upcomingEscrowBalance > 0 && ` • Upcoming: ₹${stats.upcomingEscrowBalance.toLocaleString('en-IN')}`}
              {stats.clearingHoldBalance > 0 && ` • Hold: ₹${stats.clearingHoldBalance.toLocaleString('en-IN')}`}
            </p>
          </div>

          {/* Minimal Inline Payout Action */}
          <div className="pt-2 border-t border-emerald-500/15 flex flex-wrap items-center justify-between gap-2">
            {pendingPayoutReq ? (
              <span className="text-xs font-black text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Clock size={12} /> Requested ₹{Number(pendingPayoutReq.requested_amount || 0).toLocaleString('en-IN')} • Awaiting UTR
              </span>
            ) : !hasConfiguredAccount ? (
              <button
                type="button"
                onClick={() => setIsEditingAccount(true)}
                className="w-full py-2 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-xs font-black cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Landmark size={13} /> Add UPI / Bank to Withdraw
              </button>
            ) : canRequestPayout ? (
              <button
                type="button"
                onClick={() => setShowWithdrawForm((v) => !v)}
                className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Send size={12} /> Withdraw ₹{stats.unpaidOnlineReady.toLocaleString('en-IN')}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400">
                {needsAdminVerification
                  ? 'UPI/Bank pending admin verify'
                  : thresholdAmt > 0 && stats.unpaidOnlineReady < thresholdAmt
                    ? `Min ₹${thresholdAmt.toLocaleString('en-IN')} needed to withdraw`
                    : 'No withdrawable balance yet'}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Expandable Withdraw Note Confirmation Bar */}
      {showWithdrawForm && canRequestPayout && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <input
            type="text"
            placeholder="Optional note for OzoCare payout..."
            value={payoutRequestNote}
            onChange={(e) => setPayoutRequestNote(e.target.value)}
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-white outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            disabled={isRequestingPayout}
            onClick={handleRequestWithdrawal}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Send size={13} />
            <span>{isRequestingPayout ? 'Sending...' : `Confirm Request (₹${stats.unpaidOnlineReady.toLocaleString('en-IN')})`}</span>
          </button>
          <button
            type="button"
            onClick={() => setShowWithdrawForm(false)}
            className="p-2.5 rounded-xl bg-white dark:bg-white/10 text-gray-500 cursor-pointer self-end sm:self-center"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Slim Payout Account Status Strip + Collapsible UPI/Bank Form */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/10 px-4 py-3 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <Landmark size={15} className="text-emerald-500 shrink-0" />
            <span className="font-bold text-gray-700 dark:text-gray-200">Payout Account:</span>
            {hasConfiguredAccount ? (
              <>
                <span className="font-mono font-semibold text-gray-900 dark:text-white">
                  {payoutAccount.upi_id
                    ? payoutAccount.upi_id
                    : `${payoutAccount.bank_name || 'Bank'} • ${maskAccountNumber(payoutAccount.account_number)}`}
                </span>
                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black ${
                  payoutAccount.is_verified
                    ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                    : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                }`}>
                  <ShieldCheck size={10} />
                  {payoutAccount.is_verified ? 'Verified' : 'Pending Verify'}
                </span>
              </>
            ) : (
              <span className="text-amber-600 dark:text-amber-400 font-semibold">Not configured yet</span>
            )}
          </div>

          <button
            type="button"
            onClick={() => setIsEditingAccount(!isEditingAccount)}
            className="text-xs font-black text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Edit2 size={12} /> {isEditingAccount ? 'Close' : hasConfiguredAccount ? 'Change UPI / Bank' : 'Setup UPI / Bank'}
          </button>
        </div>

        {isEditingAccount && (
          <form onSubmit={handleSaveAccount} className="pt-3 border-t border-gray-100 dark:border-white/5 space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">
                  Payout Method
                </label>
                <PortalSelect
                  value={accountForm.preferred_method}
                  onChange={(nextMethod) => setAccountForm({ ...accountForm, preferred_method: nextMethod })}
                  options={[
                    { value: 'upi', label: 'UPI Instant Transfer', icon: Wallet },
                    { value: 'bank_transfer', label: 'Bank Account (IMPS / NEFT)', icon: Landmark }
                  ]}
                />
              </div>
              <div>
                <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.account_holder_name}
                  onChange={(e) => setAccountForm({ ...accountForm, account_holder_name: e.target.value })}
                  placeholder="As per bank / PAN"
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 text-sm text-gray-900 dark:text-white font-semibold"
                />
              </div>
            </div>

            {accountForm.preferred_method === 'upi' ? (
              <div>
                <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">
                  UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.upi_id}
                  onChange={(e) => setAccountForm({ ...accountForm, upi_id: e.target.value })}
                  placeholder="e.g. draashu@oksbi"
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 text-sm text-gray-900 dark:text-white font-mono font-semibold"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.bank_name}
                    onChange={(e) => setAccountForm({ ...accountForm, bank_name: e.target.value })}
                    placeholder="e.g. SBI"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 text-sm text-gray-900 dark:text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">Account No. *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.account_number}
                    onChange={(e) => setAccountForm({ ...accountForm, account_number: e.target.value })}
                    placeholder="Account Number"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 text-sm text-gray-900 dark:text-white font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-xs text-gray-600 dark:text-gray-300 block mb-1">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.ifsc_code}
                    onChange={(e) => setAccountForm({ ...accountForm, ifsc_code: e.target.value.toUpperCase() })}
                    placeholder="SBIN0001234"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-2.5 text-sm text-gray-900 dark:text-white font-mono font-semibold uppercase"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSavingAccount}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save size={14} /> {isSavingAccount ? 'Saving...' : 'Save Account'}
            </button>
          </form>
        )}
      </div>

      {/* Minimal Earnings & Payouts Ledger */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/10 p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100 dark:border-white/5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLedgerTab('consultations')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                ledgerTab === 'consultations'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300'
              }`}
            >
              <IndianRupee size={14} /> Earnings ({ledgerItems.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('payouts')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                ledgerTab === 'payouts'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300'
              }`}
            >
              <Receipt size={14} /> Payouts ({stats.filteredPayouts.length})
            </button>
          </div>

          {ledgerTab === 'consultations' && ledgerItems.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-1.5 rounded-xl bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-xs text-gray-700 dark:text-gray-200 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download size={13} /> CSV
            </button>
          )}
        </div>

        {ledgerTab === 'consultations' ? (
          ledgerItems.length === 0 ? (
            <div className="py-10 text-center">
              <Clock className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
              <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
                No completed consultations in {activePeriodLabel.toLowerCase()}
              </p>
              <p className="text-xs text-gray-400 mt-1">
                Completed visits appear here with your net share automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-white/5 text-[11px] uppercase tracking-wider text-gray-400">
                    <th className="py-2.5 pr-4">Patient</th>
                    <th className="py-2.5 pr-4">Date</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5 text-right">Your Net Earning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {ledgerItems.map((apt) => {
                    const isOnlinePaid = apt.payment_status === 'paid'
                    const net = getAptDoctorNet(apt)

                    return (
                      <tr key={apt.id} className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]">
                        <td className="py-3 pr-4">
                          <span className="font-bold text-gray-900 dark:text-white block">{apt.patient_name}</span>
                          <span className="text-[11px] font-mono text-gray-400">Token #{apt.token_number || '-'}</span>
                        </td>
                        <td className="py-3 pr-4 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={12} /> {apt.appointment_date || new Date(apt.created_at).toLocaleDateString('en-IN')}
                          </span>
                        </td>
                        <td className="py-3 pr-4">
                          {isOnlinePaid ? (
                            apt.payout_status === 'settled' ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-bold text-[11px]">
                                <CheckCircle2 size={11} /> Received {apt.payout_reference ? `(${apt.payout_reference})` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold text-[11px]">
                                <Clock size={11} /> Due from Platform
                              </span>
                            )
                          ) : apt.payment_status === 'collected_at_clinic' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold text-[11px]">
                              Clinic Cash Collected
                            </span>
                          ) : (
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 font-bold text-[11px]">
                                Clinic Cash
                              </span>
                              {onMarkClinicCollected && (
                                <button
                                  type="button"
                                  disabled={markingId === apt.id}
                                  onClick={() => handleMarkCollected(apt.id)}
                                  className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  {markingId === apt.id ? 'Saving...' : 'Mark Paid'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <span className="font-black text-gray-900 dark:text-white">
                            ₹{net.toLocaleString('en-IN')}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="space-y-4">
            {payoutRequests.length > 0 && (
              <div className="space-y-2">
                {payoutRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-3 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-bold text-gray-900 dark:text-white">
                        ₹{Number(req.requested_amount || 0).toLocaleString('en-IN')} • {req.payout_destination}
                      </span>
                      <span className="block text-[11px] text-gray-400">
                        Requested {new Date(req.created_at).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase inline-flex items-center gap-1 ${
                      req.status === 'paid' || req.status === 'settled' || req.status === 'approved'
                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : req.status === 'rejected'
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                    }`}>
                      {req.status === 'rejected' ? <XCircle size={11} /> : <CheckCircle2 size={11} />}
                      {req.status}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {stats.filteredPayouts.length === 0 ? (
              <div className="py-10 text-center">
                <Receipt className="w-8 h-8 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                <p className="text-sm font-bold text-gray-700 dark:text-gray-300">No bank payouts received yet</p>
                <p className="text-xs text-gray-400 mt-1">
                  Settled UPI / Bank transfers from OzoCare Admin appear here with UTR numbers.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 dark:border-white/5 text-[11px] uppercase tracking-wider text-gray-400">
                      <th className="py-2.5 pr-4">Date</th>
                      <th className="py-2.5 pr-4">Destination</th>
                      <th className="py-2.5 pr-4">UTR Reference</th>
                      <th className="py-2.5 text-right">Received</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                    {stats.filteredPayouts.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3 pr-4 text-gray-500 dark:text-gray-400 whitespace-nowrap">
                          {new Date(p.created_at).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3 pr-4 text-gray-700 dark:text-gray-200 font-semibold">
                          {p.payout_destination || p.payout_method}
                        </td>
                        <td className="py-3 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {p.utr_reference}
                        </td>
                        <td className="py-3 text-right font-black text-gray-900 dark:text-white">
                          ₹{Number(p.net_payout_amount || 0).toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
