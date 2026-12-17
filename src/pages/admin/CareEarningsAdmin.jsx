import React, { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  TrendingUp,
  IndianRupee,
  Clock,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  Download,
  Copy,
  Check,
  CreditCard,
  Crown,
  Stethoscope,
  Video,
  Building2,
  ArrowUpRight,
  X,
  User,
  Phone,
  Calendar,
  Sliders,
  ShieldCheck,
  Banknote
} from 'lucide-react'
import { supabaseAdmin as supabase } from '../../lib/supabase'
import toast from 'react-hot-toast'

const formatINR = (val) => `₹${Math.round(Number(val || 0)).toLocaleString('en-IN')}`

const formatDateTimeIST = (iso) => {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
  } catch {
    return String(iso)
  }
}

const STATUS_META = {
  paid: {
    label: 'Paid',
    cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
    icon: CheckCircle2
  },
  pending: {
    label: 'Created · Pending',
    cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
    icon: Clock
  },
  failed: {
    label: 'Failed',
    cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
    icon: AlertCircle
  },
  pay_at_clinic: {
    label: 'Pay at Clinic',
    cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
    icon: Banknote
  },
  admin_grant: {
    label: 'Admin Grant',
    cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30',
    icon: ShieldCheck
  },
  cancelled: {
    label: 'Cancelled',
    cls: 'bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/25',
    icon: X
  }
}

export default function CareEarningsAdmin() {
  const [appointments, setAppointments] = useState([])
  const [subscriptions, setSubscriptions] = useState([])
  const [doctorsMap, setDoctorsMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'paid' | 'pending' | 'pay_at_clinic' | 'failed' | 'admin_grant'
  const [streamFilter, setStreamFilter] = useState('all') // 'all' | 'consultation' | 'subscription'
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedId, setCopiedId] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)

  const fetchAllPaymentRecords = async (isManual = false) => {
    if (!isManual) setLoading(true)
    try {
      const [docsRes, aptRes, subRes] = await Promise.all([
        supabase
          .from('care_doctors')
          .select('id, full_name, clinic_name, city, phone, specialty_slug, commission_pct'),
        supabase
          .from('care_appointments')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500),
        supabase
          .from('care_doctor_subscriptions')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(500)
      ])

      if (docsRes.error) throw docsRes.error
      if (aptRes.error) throw aptRes.error
      if (subRes.error) throw subRes.error

      const map = {}
      for (const d of docsRes.data || []) {
        map[d.id] = d
      }
      setDoctorsMap(map)
      setAppointments(aptRes.data || [])
      setSubscriptions(subRes.data || [])
    } catch (err) {
      console.error('[CareEarningsAdmin] Fetch error:', err)
      toast.error(err.message || 'Failed to load Care payment records')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    fetchAllPaymentRecords()
  }, [])

  const unifiedRecords = useMemo(() => {
    const items = []

    for (const sub of subscriptions) {
      const doc = doctorsMap[sub.doctor_id] || {}
      const amount = Number(sub.amount || 0)
      const isGrant = sub.gateway === 'admin_grant' || (sub.payment_status === 'paid' && amount === 0)
      const normalizedStatus = isGrant ? 'admin_grant' : (sub.payment_status || 'pending')
      const isPaidMoney = normalizedStatus === 'paid' && amount > 0

      items.push({
        uid: `sub_${sub.id}`,
        id: sub.id,
        stream: 'subscription',
        createdAt: sub.created_at,
        paidAt: sub.paid_at,
        payerName: doc.full_name || 'Doctor',
        payerPhone: doc.phone || '',
        payerTag: sub.plan_name || sub.plan_id || 'Clinic Pro',
        payerSub: `${sub.duration_days || 30} Days${doc.clinic_name ? ` • ${doc.clinic_name}` : ''}`,
        recipientName: 'Ozo Platform (100%)',
        recipientSub: 'Clinic Pro Revenue',
        modeLabel: 'Subscription',
        status: normalizedStatus,
        gateway: sub.gateway || 'razorpay',
        orderId: sub.payment_order_id || '',
        paymentId: sub.payment_id || '',
        grossAmount: amount,
        platformEarning: isPaidMoney ? amount : 0,
        doctorShare: 0,
        payoutStatus: 'platform_100',
        raw: sub,
        doctor: doc
      })
    }

    for (const apt of appointments) {
      const doc = doctorsMap[apt.doctor_id] || {}
      const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
      const gross = Number(apt.fee_amount ?? apt.consultation_fee ?? 0)
      const rawPayStatus = apt.payment_status || (apt.payment_method === 'pay_at_clinic' ? 'pay_at_clinic' : 'pending')
      const normalizedStatus =
        apt.status === 'cancelled' && rawPayStatus !== 'paid'
          ? 'cancelled'
          : rawPayStatus
      const isPaid = normalizedStatus === 'paid'
      const comm = isPaid ? Number(apt.platform_commission_amount || 0) : 0
      const docNet = isPaid ? Number(apt.doctor_net_amount ?? Math.max(0, gross - comm)) : 0

      items.push({
        uid: `apt_${apt.id}`,
        id: apt.id,
        stream: 'consultation',
        createdAt: apt.created_at,
        paidAt: apt.paid_at,
        payerName: apt.patient_name || 'Patient',
        payerPhone: apt.patient_phone || '',
        payerTag: apt.appointment_number || apt.id.slice(0, 8),
        payerSub: `${isTele ? 'Video Call' : 'In-Clinic OPD'}${apt.appointment_date ? ` • ${apt.appointment_date}` : ''}`,
        recipientName: doc.full_name || 'Doctor',
        recipientSub: [doc.clinic_name, doc.city].filter(Boolean).join(', '),
        modeLabel: isTele ? 'Video Call' : 'In-Clinic OPD',
        status: normalizedStatus,
        gateway: apt.payment_gateway || apt.payment_method || 'clinic_cash',
        orderId: apt.payment_order_id || '',
        paymentId: apt.payment_id || '',
        grossAmount: gross,
        platformEarning: comm,
        doctorShare: docNet,
        payoutStatus: apt.payout_status || 'not_applicable',
        raw: apt,
        doctor: doc
      })
    }

    return items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
  }, [appointments, subscriptions, doctorsMap])

  const summary = useMemo(() => {
    let onlinePaidGross = 0
    let onlinePaidCount = 0
    let subscriptionPaidGross = 0
    let subscriptionPaidCount = 0
    let consultationCommissions = 0
    let pendingAmount = 0
    let pendingCount = 0
    let doctorUnpaidPayable = 0
    let doctorSettled = 0
    let clinicCashGross = 0
    let clinicCashCount = 0

    for (const r of unifiedRecords) {
      if (r.stream === 'subscription') {
        if (r.status === 'paid') {
          onlinePaidGross += r.grossAmount
          onlinePaidCount += 1
          subscriptionPaidGross += r.grossAmount
          subscriptionPaidCount += 1
        } else if (r.status === 'pending') {
          pendingAmount += r.grossAmount
          pendingCount += 1
        }
      } else {
        if (r.status === 'paid') {
          onlinePaidGross += r.grossAmount
          onlinePaidCount += 1
          consultationCommissions += r.platformEarning
          if (r.payoutStatus === 'settled') doctorSettled += r.doctorShare
          else doctorUnpaidPayable += r.doctorShare
        } else if (r.status === 'pending') {
          pendingAmount += r.grossAmount
          pendingCount += 1
        } else if (r.status === 'pay_at_clinic') {
          clinicCashGross += r.grossAmount
          clinicCashCount += 1
        }
      }
    }

    return {
      onlinePaidGross,
      onlinePaidCount,
      subscriptionPaidGross,
      subscriptionPaidCount,
      consultationCommissions,
      totalPlatformRevenue: subscriptionPaidGross + consultationCommissions,
      pendingAmount,
      pendingCount,
      doctorUnpaidPayable,
      doctorSettled,
      clinicCashGross,
      clinicCashCount
    }
  }, [unifiedRecords])

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return unifiedRecords.filter((r) => {
      if (streamFilter !== 'all' && r.stream !== streamFilter) return false
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (!q) return true
      return (
        r.payerName.toLowerCase().includes(q) ||
        r.payerPhone.toLowerCase().includes(q) ||
        r.payerTag.toLowerCase().includes(q) ||
        r.recipientName.toLowerCase().includes(q) ||
        r.orderId.toLowerCase().includes(q) ||
        r.paymentId.toLowerCase().includes(q) ||
        r.gateway.toLowerCase().includes(q)
      )
    })
  }, [unifiedRecords, streamFilter, statusFilter, searchQuery])

  const copyValue = (text) => {
    if (!text) return
    navigator.clipboard?.writeText(text)
    setCopiedId(text)
    toast.success('Copied ID')
    setTimeout(() => setCopiedId(''), 1500)
  }

  const handleExportCSV = () => {
    if (filteredRecords.length === 0) {
      toast('No records to export')
      return
    }
    const headers = [
      'Created At (IST)',
      'Stream',
      'Status',
      'Created By',
      'Phone',
      'Ref / Plan',
      'Doctor / Recipient',
      'Gateway',
      'Order ID',
      'Payment ID',
      'Gross INR',
      'Platform Earning INR',
      'Doctor Share INR',
      'Paid At (IST)'
    ]
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
    const rows = filteredRecords.map((r) => [
      formatDateTimeIST(r.createdAt),
      r.stream,
      r.status,
      r.payerName,
      r.payerPhone,
      r.payerTag,
      r.recipientName,
      r.gateway,
      r.orderId,
      r.paymentId,
      r.grossAmount,
      r.platformEarning,
      r.doctorShare,
      formatDateTimeIST(r.paidAt)
    ])
    const csv = [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ozocare-earnings-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-5 max-w-[1400px] mx-auto pb-16 text-left">
      {/* Top Hero Header */}
      <div className="rounded-3xl bg-gradient-to-br from-emerald-500/12 via-teal-500/[0.06] to-transparent dark:from-emerald-950/60 dark:via-[#11171a] dark:to-[#101218] border border-emerald-500/25 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/15 px-3 py-1 rounded-full inline-flex items-center gap-1.5">
            <TrendingUp size={12} /> OzoCare Finance &amp; Audit
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-2">
            Care Earnings &amp; Payment Records
          </h1>
          <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400 mt-1">
            Live record of every payment order created, pending checkouts, paid consultations, and Clinic Pro subscriptions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-center">
          <button
            type="button"
            onClick={() => {
              setRefreshing(true)
              fetchAllPaymentRecords(true)
            }}
            className="px-4 py-2.5 rounded-2xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-800 dark:text-white flex items-center gap-2 cursor-pointer hover:border-emerald-500/40"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            className="px-4 py-2.5 rounded-2xl bg-white dark:bg-white/5 border border-gray-200 dark:border-white/15 text-xs font-bold text-gray-800 dark:text-white flex items-center gap-2 cursor-pointer hover:border-emerald-500/40"
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <Link
            to="/admin/care/payouts"
            className="px-4 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 shadow-sm shadow-emerald-600/20"
          >
            <Sliders size={14} />
            <span>Payouts &amp; Commission Settings</span>
            <ArrowUpRight size={14} />
          </Link>
        </div>
      </div>

      {/* Top 4 Earnings & Checkout KPI Cards (Right at the top!) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14171d] border border-emerald-500/30 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              Total Paid Online
            </span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/12 text-emerald-500 flex items-center justify-center">
              <IndianRupee size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
            {formatINR(summary.onlinePaidGross)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">
            {summary.onlinePaidCount} completed Razorpay / Cashfree payment(s)
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14171d] border border-purple-500/30 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-400">
              Your Care Earnings
            </span>
            <div className="w-8 h-8 rounded-xl bg-purple-500/12 text-purple-500 flex items-center justify-center">
              <Crown size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
            {formatINR(summary.totalPlatformRevenue)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">
            Pro Subs: {formatINR(summary.subscriptionPaidGross)} • Comm: {formatINR(summary.consultationCommissions)}
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14171d] border border-amber-500/30 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">
              Created / Pending Checkout
            </span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/12 text-amber-500 flex items-center justify-center">
              <Clock size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
            {formatINR(summary.pendingAmount)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">
            {summary.pendingCount} checkout order(s) created, payment not completed yet
          </p>
        </div>

        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14171d] border border-sky-500/30 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-sky-600 dark:text-sky-400">
              Doctor Payable (Online)
            </span>
            <div className="w-8 h-8 rounded-xl bg-sky-500/12 text-sky-500 flex items-center justify-center">
              <Stethoscope size={16} />
            </div>
          </div>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white">
            {formatINR(summary.doctorUnpaidPayable)}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold">
            Settled: {formatINR(summary.doctorSettled)} • Clinic Cash: {summary.clinicCashCount}
          </p>
        </div>
      </div>

      {/* Filters + Search Toolbar */}
      <div className="bg-white dark:bg-[#14171d] rounded-3xl border border-gray-200/80 dark:border-white/10 p-4 sm:p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { id: 'all', label: `All (${unifiedRecords.length})` },
              { id: 'paid', label: `Paid (${unifiedRecords.filter((r) => r.status === 'paid').length})` },
              { id: 'pending', label: `Created / Pending (${unifiedRecords.filter((r) => r.status === 'pending').length})` },
              { id: 'pay_at_clinic', label: `Pay at Clinic (${unifiedRecords.filter((r) => r.status === 'pay_at_clinic').length})` },
              { id: 'failed', label: `Failed (${unifiedRecords.filter((r) => r.status === 'failed').length})` },
              { id: 'admin_grant', label: `Grants (${unifiedRecords.filter((r) => r.status === 'admin_grant').length})` }
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-all border ${
                  statusFilter === tab.id
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-gray-50 dark:bg-white/[0.04] border-gray-200 dark:border-white/10 text-gray-700 dark:text-gray-300 hover:border-emerald-500/40'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Stream Switcher + Search */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="inline-flex p-1 rounded-xl bg-gray-100 dark:bg-white/5 border border-gray-200 dark:border-white/10">
              {[
                { id: 'all', label: 'All Types' },
                { id: 'consultation', label: 'Consultations' },
                { id: 'subscription', label: 'Subscriptions' }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStreamFilter(s.id)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition-all ${
                    streamFilter === s.id
                      ? 'bg-white dark:bg-[#1e2430] text-gray-900 dark:text-white shadow-xs'
                      : 'text-gray-500 dark:text-gray-400'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[240px]">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, phone, order_..., pay_..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-gray-50 dark:bg-black/30 border border-gray-200 dark:border-white/10 text-xs font-semibold text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
            </div>
          </div>
        </div>

        {/* Payment Records Table */}
        {loading ? (
          <div className="py-14 text-center text-sm text-gray-500 dark:text-gray-400 flex items-center justify-center gap-2">
            <RefreshCw size={16} className="animate-spin text-emerald-500" />
            <span>Loading live Care payment records...</span>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-14 text-center space-y-2 border border-dashed border-gray-200 dark:border-white/10 rounded-2xl">
            <CreditCard className="w-8 h-8 mx-auto text-gray-400" />
            <p className="text-sm font-bold text-gray-700 dark:text-gray-300">No payment records match this filter</p>
            <p className="text-xs text-gray-400">Try clearing the search or switching status tabs above.</p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-gray-200/80 dark:border-white/10">
            <table className="w-full text-left border-collapse min-w-[980px]">
              <thead>
                <tr className="bg-gray-50 dark:bg-white/[0.03] border-b border-gray-200/80 dark:border-white/10 text-[11px] font-black uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3 px-3.5">Created / Paid Time</th>
                  <th className="py-3 px-3.5">Type &amp; Plan / Mode</th>
                  <th className="py-3 px-3.5">Created By (Payer)</th>
                  <th className="py-3 px-3.5">Doctor / Recipient</th>
                  <th className="py-3 px-3.5">Status</th>
                  <th className="py-3 px-3.5">Gateway &amp; Order / Payment ID</th>
                  <th className="py-3 px-3.5 text-right">Amount</th>
                  <th className="py-3 px-3.5 text-right">Your Earning</th>
                  <th className="py-3 px-3.5 text-right">Doctor Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/[0.06] text-xs">
                {filteredRecords.map((r) => {
                  const meta = STATUS_META[r.status] || STATUS_META.pending
                  const StatusIcon = meta.icon
                  const isSub = r.stream === 'subscription'

                  return (
                    <tr
                      key={r.uid}
                      onClick={() => setSelectedRecord(r)}
                      className="hover:bg-gray-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <div className="font-bold text-gray-900 dark:text-white">{formatDateTimeIST(r.createdAt)}</div>
                        {r.paidAt && (
                          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                            Paid: {formatDateTimeIST(r.paidAt)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="flex items-center gap-2">
                          <span className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                            isSub
                              ? 'bg-purple-500/15 text-purple-500'
                              : r.modeLabel === 'Video Call'
                              ? 'bg-sky-500/15 text-sky-500'
                              : 'bg-emerald-500/15 text-emerald-500'
                          }`}>
                            {isSub ? <Crown size={14} /> : r.modeLabel === 'Video Call' ? <Video size={14} /> : <Building2 size={14} />}
                          </span>
                          <div>
                            <div className="font-black text-gray-900 dark:text-white">
                              {isSub ? 'Clinic Pro Sub' : r.modeLabel}
                            </div>
                            <div className="text-[11px] text-gray-500 dark:text-gray-400">{r.payerTag}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                          <User size={12} className="text-gray-400 shrink-0" />
                          <span>{r.payerName}</span>
                        </div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                          {r.payerPhone || r.payerSub}
                        </div>
                      </td>

                      <td className="py-3 px-3.5">
                        <div className="font-bold text-gray-800 dark:text-gray-200">{r.recipientName}</div>
                        <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate max-w-[180px]">
                          {r.recipientSub || '—'}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-black border ${meta.cls}`}>
                          <StatusIcon size={11} />
                          {meta.label}
                        </span>
                      </td>

                      <td className="py-3 px-3.5" onClick={(e) => e.stopPropagation()}>
                        <div className="space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-gray-100 dark:bg-white/10 text-[10px] font-black uppercase text-gray-700 dark:text-gray-300">
                            {r.gateway}
                          </span>
                          {r.orderId && (
                            <div className="flex items-center gap-1 font-mono text-[11px] text-gray-600 dark:text-gray-300">
                              <span className="truncate max-w-[155px]" title={r.orderId}>{r.orderId}</span>
                              <button
                                type="button"
                                onClick={() => copyValue(r.orderId)}
                                className="text-gray-400 hover:text-emerald-500 cursor-pointer"
                                title="Copy Order ID"
                              >
                                {copiedId === r.orderId ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                              </button>
                            </div>
                          )}
                          {r.paymentId && (
                            <div className="flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                              <span className="truncate max-w-[155px]" title={r.paymentId}>{r.paymentId}</span>
                              <button
                                type="button"
                                onClick={() => copyValue(r.paymentId)}
                                className="text-gray-400 hover:text-emerald-500 cursor-pointer"
                                title="Copy Payment ID"
                              >
                                {copiedId === r.paymentId ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-3.5 text-right whitespace-nowrap font-black text-gray-900 dark:text-white">
                        {formatINR(r.grossAmount)}
                      </td>

                      <td className="py-3 px-3.5 text-right whitespace-nowrap font-black text-purple-600 dark:text-purple-400">
                        {r.status === 'paid' ? formatINR(r.platformEarning) : '—'}
                      </td>

                      <td className="py-3 px-3.5 text-right whitespace-nowrap">
                        {isSub ? (
                          <span className="text-[11px] font-bold text-gray-400">—</span>
                        ) : r.status === 'paid' ? (
                          <div>
                            <div className="font-black text-emerald-600 dark:text-emerald-400">
                              {formatINR(r.doctorShare)}
                            </div>
                            <div className="text-[10px] font-bold uppercase text-gray-400">
                              {r.payoutStatus === 'settled' ? 'Settled' : 'Unpaid'}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] font-bold text-gray-400">—</span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Audit Detail Modal */}
      {selectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setSelectedRecord(null)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#14171d] border border-gray-200 dark:border-white/15 shadow-2xl p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {selectedRecord.stream === 'subscription' ? 'Doctor Pro Subscription Order' : 'Patient Consultation Order'}
                </span>
                <h3 className="text-lg font-black text-gray-900 dark:text-white mt-0.5">
                  {selectedRecord.payerName} — {formatINR(selectedRecord.grossAmount)}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRecord(null)}
                className="p-2 rounded-xl bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Created By</span>
                <span className="font-bold text-gray-900 dark:text-white block mt-0.5">{selectedRecord.payerName}</span>
                {selectedRecord.payerPhone && (
                  <span className="text-gray-500 font-mono flex items-center gap-1 mt-0.5">
                    <Phone size={11} /> {selectedRecord.payerPhone}
                  </span>
                )}
              </div>

              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Recipient</span>
                <span className="font-bold text-gray-900 dark:text-white block mt-0.5">{selectedRecord.recipientName}</span>
                <span className="text-gray-500 block mt-0.5">{selectedRecord.recipientSub || 'OzoCare'}</span>
              </div>

              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Created At (IST)</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-1 mt-0.5">
                  <Calendar size={11} /> {formatDateTimeIST(selectedRecord.createdAt)}
                </span>
              </div>

              <div className="p-3 rounded-2xl bg-gray-50 dark:bg-white/[0.03] border border-gray-200/70 dark:border-white/10">
                <span className="text-[10px] font-bold uppercase text-gray-400 block">Paid At (IST)</span>
                <span className="font-semibold text-gray-800 dark:text-gray-200 block mt-0.5">
                  {formatDateTimeIST(selectedRecord.paidAt)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 dark:bg-black/30 border border-gray-200/80 dark:border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-gray-500">Gateway</span>
                <strong className="uppercase text-gray-900 dark:text-white">{selectedRecord.gateway}</strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Gateway Order ID</span>
                <span className="font-mono font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
                  {selectedRecord.orderId || '—'}
                  {selectedRecord.orderId && (
                    <button type="button" onClick={() => copyValue(selectedRecord.orderId)} className="text-emerald-500 cursor-pointer">
                      <Copy size={12} />
                    </button>
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-gray-500">Payment ID</span>
                <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                  {selectedRecord.paymentId || 'Not Paid Yet'}
                  {selectedRecord.paymentId && (
                    <button type="button" onClick={() => copyValue(selectedRecord.paymentId)} className="text-emerald-500 cursor-pointer">
                      <Copy size={12} />
                    </button>
                  )}
                </span>
              </div>
              <div className="pt-2 border-t border-gray-200 dark:border-white/10 flex items-center justify-between">
                <span className="text-gray-500">Your Platform Earning</span>
                <strong className="text-purple-600 dark:text-purple-400">
                  {selectedRecord.status === 'paid' ? formatINR(selectedRecord.platformEarning) : '₹0 (Unpaid)'}
                </strong>
              </div>
              {selectedRecord.stream === 'consultation' && (
                <div className="flex items-center justify-between">
                  <span className="text-gray-500">Doctor Net Share ({selectedRecord.payoutStatus})</span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {selectedRecord.status === 'paid' ? formatINR(selectedRecord.doctorShare) : '—'}
                  </strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
