import React, { useEffect, useMemo, useState } from 'react'
import {
  IndianRupee,
  TrendingUp,
  Video,
  Building2,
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
  Lock,
  ArrowRight,
  Send,
  Download,
  XCircle
} from 'lucide-react'
import PortalSelect from '../components/PortalSelect'
import { getTodayISTDate } from '../../../utils/doctorSchedule'
import toast from 'react-hot-toast'

const maskAccountNumber = (num = '') => {
  const s = String(num || '').trim()
  if (s.length <= 4) return s
  return `${'•'.repeat(Math.max(4, s.length - 4))}${s.slice(-4)}`
}

export default function DoctorEarningsView({
  doctor,
  allowClinic = true,
  appointments,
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
  const [filterPeriod, setFilterPeriod] = useState('all') // 'today' | 'month' | 'all'
  const [ledgerTab, setLedgerTab] = useState('consultations') // 'consultations' | 'payouts'
  const [isEditingAccount, setIsEditingAccount] = useState(false)
  const [isSavingAccount, setIsSavingAccount] = useState(false)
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

  const todayStr = getTodayISTDate()
  const monthPrefix = todayStr.slice(0, 7)

  const stats = useMemo(() => {
    const completed = appointments.filter(a => a.status === 'completed')
    const pending = appointments.filter(a => a.status === 'booked' || a.status === 'in_consultation')

    let totalRevenue = 0
    let todayRevenue = 0
    let monthRevenue = 0
    let inClinicRevenue = 0
    let teleconsultRevenue = 0
    let inClinicCount = 0
    let teleconsultCount = 0

    let onlineGross = 0
    let onlineCommission = 0
    let unpaidOnlinePayout = 0
    let unpaidOnlineCount = 0
    let clearingHoldBalance = 0
    let clearingHoldCount = 0
    let settledOnlinePayout = 0
    let inEscrowBalance = 0
    let inEscrowCount = 0
    let clinicCashTotal = 0
    let clinicCashPendingCollect = 0

    const holdMs = Math.max(0, Number(payoutHoldHours || 0)) * 3600 * 1000
    const nowMs = Date.now()

    pending.forEach((apt) => {
      if (apt.payment_status === 'paid') {
        const fee = getAptFee(apt)
        const comm = Number(apt.platform_commission_amount || 0)
        const net = apt.doctor_net_amount != null ? Number(apt.doctor_net_amount) : Math.max(0, fee - comm)
        inEscrowBalance += net
        inEscrowCount += 1
      }
    })

    completed.forEach((apt) => {
      const fee = getAptFee(apt)
      const dateStr = (apt.appointment_date || apt.created_at || '').slice(0, 10)
      const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'

      totalRevenue += fee
      if (dateStr === todayStr) todayRevenue += fee
      if (dateStr.startsWith(monthPrefix)) monthRevenue += fee

      if (isTele) {
        teleconsultRevenue += fee
        teleconsultCount += 1
      } else {
        inClinicRevenue += fee
        inClinicCount += 1
      }

      if (apt.payment_status === 'paid') {
        const comm = Number(apt.platform_commission_amount || 0)
        const net = apt.doctor_net_amount != null ? Number(apt.doctor_net_amount) : Math.max(0, fee - comm)
        onlineGross += fee
        onlineCommission += comm
        if (apt.payout_status === 'settled') {
          settledOnlinePayout += net
        } else {
          const paidAnchor = apt.paid_at || apt.updated_at || apt.created_at
          const paidMs = paidAnchor ? new Date(paidAnchor).getTime() : 0
          const isMatured = holdMs === 0 || (paidMs > 0 && nowMs - paidMs >= holdMs)
          if (isMatured) {
            unpaidOnlinePayout += net
            unpaidOnlineCount += 1
          } else {
            clearingHoldBalance += net
            clearingHoldCount += 1
          }
        }
      } else if (apt.payment_status === 'collected_at_clinic') {
        clinicCashTotal += fee
      } else {
        clinicCashPendingCollect += fee
      }
    })

    const expectedPipeline = pending.reduce((sum, apt) => sum + getAptFee(apt), 0)

    return {
      completed,
      pending,
      totalRevenue,
      todayRevenue,
      monthRevenue,
      inClinicRevenue,
      teleconsultRevenue,
      inClinicCount,
      teleconsultCount,
      expectedPipeline,
      onlineGross,
      onlineCommission,
      unpaidOnlinePayout,
      unpaidOnlineCount,
      clearingHoldBalance,
      clearingHoldCount,
      settledOnlinePayout,
      inEscrowBalance,
      inEscrowCount,
      clinicCashTotal,
      clinicCashPendingCollect
    }
  }, [appointments, doctor, todayStr, monthPrefix, payoutHoldHours])

  const ledgerItems = useMemo(() => {
    return stats.completed.filter((apt) => {
      const dateStr = (apt.appointment_date || apt.created_at || '').slice(0, 10)
      if (filterPeriod === 'today') return dateStr === todayStr
      if (filterPeriod === 'month') return dateStr.startsWith(monthPrefix)
      return true
    })
  }, [stats.completed, filterPeriod, todayStr, monthPrefix])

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
    const header = ['Token', 'Patient', 'Date', 'Mode', 'Payment Status', 'Gross Fee', 'Platform Commission', 'Doctor Net', 'Payout Status', 'UTR Reference']
    const rows = ledgerItems.map((apt) => {
      const fee = getAptFee(apt)
      const isOnlinePaid = apt.payment_status === 'paid'
      const comm = isOnlinePaid ? Number(apt.platform_commission_amount || 0) : 0
      const net = isOnlinePaid ? (apt.doctor_net_amount != null ? Number(apt.doctor_net_amount) : Math.max(0, fee - comm)) : fee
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
    toast.success('Earnings statement downloaded!')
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
    if (ok) setPayoutRequestNote('')
  }

  const thresholdAmt = Math.max(0, Number(minPayoutThreshold ?? 500))
  const thresholdProgressPct =
    thresholdAmt <= 0 ? 100 : Math.min(100, Math.round((stats.unpaidOnlinePayout / thresholdAmt) * 100))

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
    stats.unpaidOnlinePayout > 0 &&
    stats.unpaidOnlinePayout >= thresholdAmt &&
    hasConfiguredAccount

  return (
    <div className="space-y-6">
      {/* Top Revenue & Payout Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-emerald-200/80 dark:border-emerald-500/20 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Wallet size={22} />
            </div>
            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              {stats.unpaidOnlineCount} Due
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Pending Online Payout</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.unpaidOnlinePayout.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            Settled: ₹{stats.settledOnlinePayout.toLocaleString('en-IN')}
            {stats.clearingHoldBalance > 0 ? ` • ₹${stats.clearingHoldBalance.toLocaleString('en-IN')} clearing (${payoutHoldHours}h)` : ''}
            {stats.inEscrowBalance > 0 ? ` • ₹${stats.inEscrowBalance.toLocaleString('en-IN')} in escrow` : ''}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <TrendingUp size={22} />
            </div>
            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-400">
              Today
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Lifetime Earnings</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            Today: ₹{stats.todayRevenue.toLocaleString('en-IN')} • Month: ₹{stats.monthRevenue.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Building2 size={22} />
            </div>
            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400">
              0% Fee
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Clinic Direct Cash</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.clinicCashTotal.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            {stats.inClinicCount} OPD visits
            {stats.clinicCashPendingCollect > 0 ? ` • ₹${stats.clinicCashPendingCollect.toLocaleString('en-IN')} unmarked` : ` • ₹${doctor?.consultation_fee ?? 0}/visit`}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Video size={22} />
            </div>
            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-purple-50 dark:bg-purple-500/10 text-purple-600 dark:text-purple-400">
              Queue ₹{stats.expectedPipeline.toLocaleString('en-IN')}
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Video Teleconsult</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.teleconsultRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            {stats.teleconsultCount} calls • {platformCommissionPct}% platform fee on online
          </p>
        </div>
      </div>

      {/* YouTube-Style Platform Escrow & Withdrawal Request Wallet */}
      <div className="bg-gradient-to-br from-emerald-500/[0.08] via-teal-500/[0.05] to-sky-500/[0.06] rounded-2xl border border-emerald-500/25 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider bg-emerald-600 text-white flex items-center gap-1">
                <Lock size={11} /> OzoCare Wallet &amp; Payouts
              </span>
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400 flex items-center gap-1 flex-wrap">
                Patient pays OzoCare <ArrowRight size={12} /> {platformCommissionPct}% platform fee deducted <ArrowRight size={12} /> {(100 - Number(platformCommissionPct || 0)).toFixed(1).replace(/\.0$/, '')}% goes to your Wallet
              </span>
            </div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white">
              Available to Withdraw: ₹{stats.unpaidOnlinePayout.toLocaleString('en-IN')}
              {stats.inEscrowBalance > 0 && (
                <span className="ml-2 text-sm font-bold text-sky-600 dark:text-sky-400">
                  (+₹{stats.inEscrowBalance.toLocaleString('en-IN')} from upcoming visits)
                </span>
              )}
            </h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">
              {needsAdminVerification
                ? 'Your saved UPI / Bank account is awaiting Admin verification before withdrawals can be requested.'
                : thresholdAmt > 0
                  ? stats.unpaidOnlinePayout >= thresholdAmt
                    ? `You have reached the ₹${thresholdAmt.toLocaleString('en-IN')} payout threshold. Request settlement to your configured UPI / Bank anytime.`
                    : `Reach ₹${thresholdAmt.toLocaleString('en-IN')} minimum balance to request a payout (${thresholdProgressPct}% reached).`
                  : 'No minimum payout threshold set — request withdrawal anytime your balance is positive.'}
              {payoutHoldHours > 0 && ` (${payoutHoldHours}h clearing hold applies per visit.)`}
            </p>
          </div>

          {pendingPayoutReq ? (
            <div className="px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-500/30 text-sm shrink-0">
              <p className="font-black text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Clock size={15} /> Withdrawal Requested: ₹{Number(pendingPayoutReq.requested_amount || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-xs text-gray-600 dark:text-gray-300 mt-0.5">
                To {pendingPayoutReq.payout_destination} • Awaiting Admin UTR
              </p>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
              <input
                type="text"
                placeholder="Optional payout note..."
                value={payoutRequestNote}
                onChange={(e) => setPayoutRequestNote(e.target.value)}
                className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-black/30 border border-gray-200 dark:border-white/10 text-sm font-medium text-gray-900 dark:text-white outline-none focus:border-emerald-500"
              />
              <button
                type="button"
                disabled={!canRequestPayout || isRequestingPayout}
                onClick={handleRequestWithdrawal}
                className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-gray-300 dark:disabled:bg-white/10 disabled:text-gray-500 text-white text-sm font-black flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-colors"
              >
                <Send size={15} />
                <span>
                  {isRequestingPayout
                    ? 'Submitting...'
                    : `Request Payout (₹${stats.unpaidOnlinePayout.toLocaleString('en-IN')})`}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Payout Threshold Progress Bar */}
        {thresholdAmt > 0 && (
          <div className="space-y-1.5">
            <div className="w-full h-2.5 rounded-full bg-gray-200/80 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  thresholdProgressPct >= 100 ? 'bg-emerald-500' : 'bg-sky-500'
                }`}
                style={{ width: `${thresholdProgressPct}%` }}
              />
            </div>
            <div className="flex justify-between text-xs font-bold text-gray-500 dark:text-gray-400">
              <span>₹{stats.unpaidOnlinePayout.toLocaleString('en-IN')} Ready</span>
              <span>Threshold: ₹{thresholdAmt.toLocaleString('en-IN')}</span>
            </div>
          </div>
        )}
      </div>

      {/* Secure Payout Account Setup (UPI / Bank) */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Landmark size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-black text-gray-900 dark:text-white">
                  Payout Bank &amp; UPI Settlement Account
                </h3>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 ${
                  hasConfiguredAccount
                    ? 'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400'
                }`}>
                  <ShieldCheck size={12} />
                  {hasConfiguredAccount ? 'Configured & Encrypted' : 'Action Required for Payouts'}
                </span>
              </div>
              {hasConfiguredAccount && !isEditingAccount ? (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Active Method: <strong className="text-gray-900 dark:text-white uppercase">{payoutAccount.preferred_method?.replace('_', ' ')}</strong>
                  {payoutAccount.upi_id ? ` • UPI: ${payoutAccount.upi_id}` : ''}
                  {payoutAccount.account_number ? ` • A/C: ${maskAccountNumber(payoutAccount.account_number)} (${payoutAccount.ifsc_code || ''})` : ''}
                </p>
              ) : (
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Add your UPI ID or Bank Account to receive automated/verified settlements from OzoCare Admin for online-paid consultations.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEditingAccount(!isEditingAccount)}
            className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-800 dark:text-white text-sm font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer shrink-0"
          >
            <Edit2 size={14} /> {isEditingAccount ? 'Cancel' : hasConfiguredAccount ? 'Edit Payout Details' : 'Setup Payout Account'}
          </button>
        </div>

        {isEditingAccount && (
          <form onSubmit={handleSaveAccount} className="pt-4 border-t border-gray-100 dark:border-white/5 space-y-4 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                  Preferred Payout Method
                </label>
                <PortalSelect
                  value={accountForm.preferred_method}
                  onChange={(nextMethod) => setAccountForm({ ...accountForm, preferred_method: nextMethod })}
                  options={[
                    {
                      value: 'upi',
                      label: 'UPI Instant Transfer',
                      description: 'Fast settlement directly to your verified UPI ID',
                      icon: Wallet
                    },
                    {
                      value: 'bank_transfer',
                      label: 'Bank Account (IMPS / NEFT)',
                      description: 'Direct settlement to your bank account via IFSC',
                      icon: Landmark
                    }
                  ]}
                />
              </div>
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                  Account Holder Name *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.account_holder_name}
                  onChange={(e) => setAccountForm({ ...accountForm, account_holder_name: e.target.value })}
                  placeholder="As per bank / PAN records"
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-semibold"
                />
              </div>
            </div>

            {accountForm.preferred_method === 'upi' ? (
              <div>
                <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">
                  Verified UPI ID *
                </label>
                <input
                  type="text"
                  required
                  value={accountForm.upi_id}
                  onChange={(e) => setAccountForm({ ...accountForm, upi_id: e.target.value })}
                  placeholder="e.g. draashu@oksbi or 9876543210@ybl"
                  className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-mono font-semibold"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">Bank Name *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.bank_name}
                    onChange={(e) => setAccountForm({ ...accountForm, bank_name: e.target.value })}
                    placeholder="e.g. State Bank of India"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">Account Number *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.account_number}
                    onChange={(e) => setAccountForm({ ...accountForm, account_number: e.target.value })}
                    placeholder="Bank A/C Number"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-mono font-semibold"
                  />
                </div>
                <div>
                  <label className="font-bold text-gray-700 dark:text-gray-300 block mb-1.5">IFSC Code *</label>
                  <input
                    type="text"
                    required
                    value={accountForm.ifsc_code}
                    onChange={(e) => setAccountForm({ ...accountForm, ifsc_code: e.target.value.toUpperCase() })}
                    placeholder="e.g. SBIN0001234"
                    className="w-full bg-gray-50 dark:bg-white/5 border border-gray-200 dark:border-white/10 rounded-xl p-3 text-sm text-gray-900 dark:text-white font-mono font-semibold uppercase"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSavingAccount}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white font-bold text-sm flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save size={15} /> {isSavingAccount ? 'Saving...' : 'Save Payout Account'}
            </button>
          </form>
        )}
      </div>

      {/* Fee Schedule Banner */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5 flex-1">
          <h3 className="text-base font-black text-gray-900 dark:text-white">
            Active Consultation Fee &amp; Commission Split
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {allowClinic && (
              <>
                In-Clinic OPD: <strong className="text-gray-800 dark:text-gray-200">₹{doctor?.consultation_fee ?? 0}</strong> (0% fee) •{' '}
              </>
            )}
            Video Teleconsult: <strong className="text-gray-800 dark:text-gray-200">₹{doctor?.teleconsult_fee || doctor?.consultation_fee || 0}</strong> •
            Your Share (Online): <strong className="text-emerald-600 dark:text-emerald-400">{(100 - Number(platformCommissionPct || 0)).toFixed(1).replace(/\.0$/, '')}%</strong> •
            Platform Commission: <strong className="text-purple-600 dark:text-purple-400">{platformCommissionPct}%</strong>
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateProfile}
          className="px-4 py-2.5 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-gray-800 dark:text-white text-sm font-bold flex items-center gap-1.5 self-start sm:self-center cursor-pointer shrink-0"
        >
          <Sliders size={15} /> Update Fees
        </button>
      </div>

      {/* Ledger Tabs: Consultations vs Payout Settlements */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-white/5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setLedgerTab('consultations')}
              className={`px-4 py-2 rounded-xl text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                ledgerTab === 'consultations'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300'
              }`}
            >
              <IndianRupee size={15} /> Consultation Ledger ({ledgerItems.length})
            </button>
            <button
              type="button"
              onClick={() => setLedgerTab('payouts')}
              className={`px-4 py-2 rounded-xl text-sm font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                ledgerTab === 'payouts'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-300'
              }`}
            >
              <Receipt size={15} /> Payout Settlements ({payoutHistory.length})
            </button>
          </div>

          {ledgerTab === 'consultations' && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {[
                { id: 'all', label: 'All Time' },
                { id: 'month', label: 'This Month' },
                { id: 'today', label: 'Today' }
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setFilterPeriod(p.id)}
                  className={`px-3.5 py-2 rounded-xl font-bold transition-colors cursor-pointer ${
                    filterPeriod === p.id
                      ? 'bg-emerald-600 text-white'
                      : 'bg-gray-100 dark:bg-white/5 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              {ledgerItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="px-3.5 py-2 rounded-xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/10 hover:border-emerald-500/40 text-gray-700 dark:text-gray-200 font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download size={14} /> CSV
                </button>
              )}
            </div>
          )}
        </div>

        {ledgerTab === 'consultations' ? (
          ledgerItems.length === 0 ? (
            <div className="py-12 text-center">
              <Clock className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
              <p className="text-base font-bold text-gray-700 dark:text-gray-300">No completed consultations in this period</p>
              <p className="text-sm text-gray-400 mt-1">Completed patient tokens and video consultations appear here automatically.</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-white/5 text-xs uppercase tracking-wider text-gray-400">
                    <th className="py-3 pr-4">Token</th>
                    <th className="py-3 pr-4">Patient</th>
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 pr-4">Payment</th>
                    <th className="py-3 pr-4">Payout</th>
                    <th className="py-3 text-right">Net Earning</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                  {ledgerItems.map((apt) => {
                    const fee = getAptFee(apt)
                    const isOnlinePaid = apt.payment_status === 'paid'
                    const comm = isOnlinePaid ? Number(apt.platform_commission_amount || 0) : 0
                    const net = isOnlinePaid
                      ? (apt.doctor_net_amount != null ? Number(apt.doctor_net_amount) : Math.max(0, fee - comm))
                      : fee

                    return (
                      <tr key={apt.id} className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]">
                        <td className="py-3.5 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          #{apt.token_number || '-'}
                        </td>
                        <td className="py-3.5 pr-4 font-bold text-gray-900 dark:text-white">
                          {apt.patient_name}
                        </td>
                        <td className="py-3.5 pr-4 text-gray-500 dark:text-gray-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Calendar size={13} /> {apt.appointment_date || new Date(apt.created_at).toLocaleDateString('en-IN')}
                          </span>
                        </td>
                        <td className="py-3.5 pr-4">
                          {isOnlinePaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
                              <CheckCircle2 size={12} /> Online Paid
                            </span>
                          ) : apt.payment_status === 'collected_at_clinic' ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 font-bold text-xs">
                              <CheckCircle2 size={12} /> Clinic Cash Collected
                            </span>
                          ) : (
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold text-xs">
                                Pay at Clinic
                              </span>
                              {onMarkClinicCollected && (
                                <button
                                  type="button"
                                  disabled={markingId === apt.id}
                                  onClick={() => handleMarkCollected(apt.id)}
                                  className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer disabled:opacity-50"
                                >
                                  {markingId === apt.id ? 'Saving...' : 'Mark Collected'}
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          {isOnlinePaid ? (
                            apt.payout_status === 'settled' ? (
                              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 font-mono">
                                Settled • {apt.payout_reference || 'UTR'}
                              </span>
                            ) : (
                              <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                Pending Settlement
                              </span>
                            )
                          ) : (
                            <span className="text-xs text-gray-400">Direct at Clinic</span>
                          )}
                        </td>
                        <td className="py-3.5 text-right">
                          <span className="font-black text-gray-900 dark:text-white">
                            ₹{net.toLocaleString('en-IN')}
                          </span>
                          {comm > 0 && (
                            <span className="block text-xs text-gray-400">
                              Gross ₹{fee} − ₹{comm} fee
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          <div className="space-y-6">
            {payoutRequests.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-gray-400">
                  Withdrawal Requests History ({payoutRequests.length})
                </h4>
                <div className="space-y-2">
                  {payoutRequests.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <p className="font-bold text-gray-900 dark:text-white">
                          ₹{Number(req.requested_amount || 0).toLocaleString('en-IN')} • {req.payout_destination}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Requested {new Date(req.created_at).toLocaleDateString('en-IN')}
                          {req.admin_note ? ` • Admin Note: ${req.admin_note}` : ''}
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase inline-flex items-center gap-1 self-start sm:self-center ${
                        req.status === 'paid' || req.status === 'settled' || req.status === 'approved'
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : req.status === 'rejected'
                          ? 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                          : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                      }`}>
                        {req.status === 'rejected' ? <XCircle size={12} /> : <CheckCircle2 size={12} />}
                        {req.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {payoutHistory.length === 0 ? (
              <div className="py-12 text-center">
                <Receipt className="w-10 h-10 mx-auto text-gray-300 dark:text-gray-600 mb-2" />
                <p className="text-base font-bold text-gray-700 dark:text-gray-300">No payouts settled yet</p>
                <p className="text-sm text-gray-400 mt-1">
                  When OzoCare Admin transfers online-collected consultation fees to your UPI/Bank, UTR receipts appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-100 dark:border-white/5 text-xs uppercase tracking-wider text-gray-400">
                      <th className="py-3 pr-4">Settled Date</th>
                      <th className="py-3 pr-4">Consultations</th>
                      <th className="py-3 pr-4">Method &amp; Destination</th>
                      <th className="py-3 pr-4">UTR Reference</th>
                      <th className="py-3 text-right">Net Settled</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                    {payoutHistory.map((p) => (
                      <tr key={p.id}>
                        <td className="py-3.5 pr-4 text-gray-600 dark:text-gray-300">
                          {new Date(p.created_at).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-3.5 pr-4 font-bold text-gray-900 dark:text-white">
                          {p.appointment_ids?.length || 0} visits
                        </td>
                        <td className="py-3.5 pr-4 text-gray-500 dark:text-gray-400 uppercase text-xs font-bold">
                          {p.payout_method?.replace('_', ' ')} • {p.payout_destination || 'Account'}
                        </td>
                        <td className="py-3.5 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                          {p.utr_reference}
                        </td>
                        <td className="py-3.5 text-right font-black text-gray-900 dark:text-white">
                          ₹{Number(p.net_payout_amount || 0).toLocaleString('en-IN')}
                          {p.commission_amount > 0 && (
                            <span className="block text-xs font-normal text-gray-400">
                              Gross ₹{p.gross_amount} − ₹{p.commission_amount} fee
                            </span>
                          )}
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
