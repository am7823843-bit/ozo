import React, { useMemo, useState } from 'react'
import {
  IndianRupee,
  TrendingUp,
  Video,
  Building2,
  CheckCircle2,
  Clock,
  Calendar,
  Sliders
} from 'lucide-react'

export default function DoctorEarningsView({
  doctor,
  appointments,
  onNavigateProfile
}) {
  const [filterPeriod, setFilterPeriod] = useState('all') // 'today' | 'month' | 'all'

  const getAptFee = (apt) => {
    const raw = apt.consultation_fee ?? apt.fee_amount
    if (raw != null && !Number.isNaN(Number(raw))) return Number(raw)
    const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
    return Number(isTele ? (doctor?.teleconsult_fee || doctor?.consultation_fee || 0) : (doctor?.consultation_fee || 0))
  }

  const todayStr = new Date().toISOString().split('T')[0]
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
      expectedPipeline
    }
  }, [appointments, doctor, todayStr, monthPrefix])

  const ledgerItems = useMemo(() => {
    return stats.completed.filter((apt) => {
      const dateStr = (apt.appointment_date || apt.created_at || '').slice(0, 10)
      if (filterPeriod === 'today') return dateStr === todayStr
      if (filterPeriod === 'month') return dateStr.startsWith(monthPrefix)
      return true
    })
  }, [stats.completed, filterPeriod, todayStr, monthPrefix])

  return (
    <div className="space-y-6">
      {/* Top Revenue Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <IndianRupee size={22} />
            </div>
            <span className="text-xs font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              Completed
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Total Earnings</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.totalRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            Across {stats.completed.length} completed consultations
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
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Today&apos;s Revenue</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.todayRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            This month: ₹{stats.monthRevenue.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white dark:bg-[#141416] p-5 rounded-2xl border border-gray-200/80 dark:border-white/5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Building2 size={22} />
            </div>
          </div>
          <p className="text-xs font-bold uppercase tracking-wider text-gray-400">In-Clinic OPD</p>
          <p className="text-2xl sm:text-3xl font-black text-gray-900 dark:text-white mt-1.5">
            ₹{stats.inClinicRevenue.toLocaleString('en-IN')}
          </p>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1.5">
            {stats.inClinicCount} visits • ₹{doctor?.consultation_fee ?? 0}/visit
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
            {stats.teleconsultCount} calls • ₹{doctor?.teleconsult_fee || doctor?.consultation_fee || 0}/call
          </p>
        </div>
      </div>

      {/* Fee Schedule Banner */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div>
          <h3 className="text-base font-black text-gray-900 dark:text-white">
            Active Consultation Fee Schedule
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            In-Clinic OPD: <strong className="text-gray-800 dark:text-gray-200">₹{doctor?.consultation_fee ?? 0}</strong> •
            Video Teleconsult: <strong className="text-gray-800 dark:text-gray-200">₹{doctor?.teleconsult_fee || doctor?.consultation_fee || 0}</strong> •
            Upcoming Queue Value: <strong className="text-emerald-600 dark:text-emerald-400">₹{stats.expectedPipeline.toLocaleString('en-IN')}</strong>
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

      {/* Consultation Revenue Ledger */}
      <div className="bg-white dark:bg-[#141416] rounded-2xl border border-gray-200/80 dark:border-white/5 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-gray-100 dark:border-white/5">
          <div>
            <h3 className="text-lg font-black text-gray-900 dark:text-white">Consultation Earnings Ledger</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400">Itemized fee history from completed consultations</p>
          </div>
          <div className="flex items-center gap-2 text-sm">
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
          </div>
        </div>

        {ledgerItems.length === 0 ? (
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
                  <th className="py-3 pr-4">Mode</th>
                  <th className="py-3 pr-4">Date &amp; Slot</th>
                  <th className="py-3 pr-4">Payment</th>
                  <th className="py-3 text-right">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-white/5">
                {ledgerItems.map((apt) => {
                  const isTele = apt.consultation_type === 'teleconsult' || apt.consultation_mode === 'teleconsult'
                  const fee = getAptFee(apt)
                  return (
                    <tr key={apt.id} className="hover:bg-gray-50/70 dark:hover:bg-white/[0.02]">
                      <td className="py-3 pr-4 font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        #{apt.token_number || '-'}
                      </td>
                      <td className="py-3 pr-4 font-bold text-gray-900 dark:text-white">
                        {apt.patient_name}
                      </td>
                      <td className="py-3 pr-4 text-gray-600 dark:text-gray-300">
                        {isTele ? '📹 Video Call' : '🏥 In-Clinic OPD'}
                      </td>
                      <td className="py-3.5 pr-4 text-gray-500 dark:text-gray-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar size={13} /> {apt.appointment_date || new Date(apt.created_at).toLocaleDateString('en-IN')}
                        </span>
                      </td>
                      <td className="py-3.5 pr-4">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
                          <CheckCircle2 size={12} /> {(apt.payment_status || 'pay_at_clinic').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-3.5 text-right font-black text-gray-900 dark:text-white">
                        ₹{fee.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
