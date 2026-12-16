import React, { useState } from 'react'
import {
  Phone,
  CheckCircle2,
  Lock,
  Sparkles,
  Calendar,
  Eye,
  EyeOff,
  Loader2,
  History
} from 'lucide-react'
import {
  CLINIC_PRO_BENEFITS,
  hasActiveReceptionSubscription,
  getReceptionDaysRemaining
} from '../../../utils/receptionSubscription'

export default function ReceptionDeskSubscriptionCard({
  doctor,
  receptionConfig,
  subscriptionHistory = [],
  onSubscribe,
  onToggleShow
}) {
  const [submittingPlanId, setSubmittingPlanId] = useState(null)
  const [togglingShow, setTogglingShow] = useState(false)
  const [showPlansDrawer, setShowPlansDrawer] = useState(false)

  const isActive = hasActiveReceptionSubscription(doctor)
  const daysLeft = getReceptionDaysRemaining(doctor?.reception_desk_expires_at)
  const isVisible = Boolean(isActive && doctor?.show_reception_contact)
  const addonEnabled = receptionConfig?.enabled !== false
  const activePlans = (receptionConfig?.plans || []).filter((p) => p.enabled !== false)
  const paidHistory = (subscriptionHistory || []).filter((s) => s.payment_status === 'paid')

  const handleBuy = async (planId) => {
    setSubmittingPlanId(planId)
    try {
      const ok = await onSubscribe(planId)
      if (ok) setShowPlansDrawer(false)
    } finally {
      setSubmittingPlanId(null)
    }
  }

  const handleToggleVisibility = async () => {
    setTogglingShow(true)
    try {
      await onToggleShow(!doctor?.show_reception_contact)
    } finally {
      setTogglingShow(false)
    }
  }

  return (
    <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-teal-500/[0.06] via-emerald-500/[0.03] to-transparent border border-teal-500/25 space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
            isActive
              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              : 'bg-teal-500/15 text-teal-600 dark:text-teal-400'
          }`}>
            {isActive ? <Phone size={18} /> : <Lock size={18} />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm sm:text-base font-black text-gray-900 dark:text-white">
                OzoCare Clinic Pro (Address, Map, Call &amp; Priority)
              </h4>
              {isActive ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 size={11} /> Active • {daysLeft}d left
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <Lock size={11} /> Clinic Pro Add-On
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-0.5 leading-relaxed">
              Unlock your full public <strong>Clinic Address &amp; Google Maps Directions</strong>, <strong>Call &amp; WhatsApp</strong> buttons, top directory placement, and custom clinic notice.
            </p>
          </div>
        </div>

        {isActive && (
          <button
            type="button"
            disabled={togglingShow}
            onClick={handleToggleVisibility}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border cursor-pointer transition-all shrink-0 self-start sm:self-center ${
              isVisible
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                : 'bg-white dark:bg-white/10 text-gray-700 dark:text-gray-200 border-gray-200 dark:border-white/15'
            }`}
          >
            {togglingShow ? (
              <Loader2 size={14} className="animate-spin" />
            ) : isVisible ? (
              <Eye size={14} />
            ) : (
              <EyeOff size={14} />
            )}
            <span>{isVisible ? 'Public Details ON' : 'Public Details OFF'}</span>
          </button>
        )}
      </div>

      {/* Included Pro Benefits Checklist */}
      {(!isActive || showPlansDrawer) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-gray-700 dark:text-gray-300">
          {CLINIC_PRO_BENEFITS.map((benefit, i) => (
            <div key={i} className="flex items-start gap-1.5 bg-white/60 dark:bg-white/[0.03] px-2.5 py-1.5 rounded-lg border border-teal-500/15">
              <CheckCircle2 size={12} className="text-teal-500 shrink-0 mt-0.5" />
              <span className="leading-snug">{benefit}</span>
            </div>
          ))}
        </div>
      )}

      {/* Active Subscription Summary Bar */}
      {isActive && (
        <div className="p-3.5 rounded-xl bg-white/80 dark:bg-black/25 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-4 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-bold text-gray-700 dark:text-gray-200">
              <Calendar size={14} className="text-emerald-500" />
              Valid till{' '}
              <strong>
                {new Date(doctor.reception_desk_expires_at).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })}
              </strong>
            </span>
            {!doctor?.phone && (
              <span className="text-amber-600 dark:text-amber-400 font-bold">
                Add your Contact Phone above and click Save to display buttons!
              </span>
            )}
          </div>

          {addonEnabled && activePlans.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPlansDrawer((v) => !v)}
              className="text-xs font-black text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {showPlansDrawer ? 'Hide Renewal Plans' : '+ Extend / Renew Validity'}
            </button>
          )}
        </div>
      )}

      {/* Plans Grid (Shown if not active OR doctor clicked Extend/Renew) */}
      {(!isActive || showPlansDrawer) && (
        addonEnabled && activePlans.length > 0 ? (
          <div className="space-y-2.5">
            {isActive && (
              <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                Renewing now adds full plan days on top of your remaining {daysLeft} days automatically.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activePlans.map((plan) => {
                const isBusy = submittingPlanId === plan.id
                const isPopular = plan.id === 'quarterly'
                return (
                  <div
                    key={plan.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 transition-all ${
                      isPopular
                        ? 'bg-white dark:bg-[#191d24] border-teal-500/50 shadow-md ring-1 ring-teal-500/20'
                        : 'bg-white/90 dark:bg-[#14171c] border-gray-200 dark:border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isPopular
                            ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300'
                            : 'bg-gray-100 dark:bg-white/10 text-gray-500 dark:text-gray-400'
                        }`}>
                          {plan.badge || plan.id}
                        </span>
                        <span className="text-[11px] font-bold text-gray-400">
                          {plan.duration_days} Days
                        </span>
                      </div>

                      <h5 className="text-sm font-black text-gray-900 dark:text-white mt-2">
                        {plan.name}
                      </h5>

                      <div className="flex items-baseline gap-1 mt-1">
                        <span className="text-2xl font-black text-gray-900 dark:text-white">
                          ₹{Number(plan.price).toLocaleString('en-IN')}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          / {plan.duration_days}d
                        </span>
                      </div>

                      <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1.5 flex items-center gap-1">
                        <CheckCircle2 size={11} className="text-teal-500 shrink-0" />
                        <span>Address, Maps, Call, WhatsApp &amp; Pro badge</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(submittingPlanId) || Number(plan.price) < 1}
                      onClick={() => handleBuy(plan.id)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                        isPopular
                          ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:brightness-105 text-white shadow-sm'
                          : 'bg-gray-900 hover:bg-gray-800 dark:bg-white/10 dark:hover:bg-white/20 text-white'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Processing...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles size={13} />
                          <span>{isActive ? `Extend ₹${plan.price}` : `Pay ₹${plan.price} & Unlock`}</span>
                        </>
                      )}
                    </button>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="p-3 rounded-xl bg-white/70 dark:bg-white/[0.03] border border-gray-200 dark:border-white/10 text-xs text-gray-500 dark:text-gray-400">
            Reception Desk subscription plans are currently paused by Admin. Contact OzoCare support to enable your clinic desk contact.
          </div>
        )
      )}

      {/* Compact Subscription Invoice History */}
      {paidHistory.length > 0 && (
        <div className="pt-2 border-t border-teal-500/15 flex items-center justify-between gap-2 flex-wrap text-[11px] text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1 font-bold">
            <History size={12} className="text-teal-500" />
            Last Payment: {paidHistory[0].plan_name} (
            {Number(paidHistory[0].amount) > 0 ? `₹${paidHistory[0].amount}` : 'Admin Grant'}) on{' '}
            {new Date(paidHistory[0].paid_at || paidHistory[0].created_at).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            })}
          </span>
          {paidHistory[0].payment_id && (
            <span className="font-mono text-[10px]">Ref: {paidHistory[0].payment_id}</span>
          )}
        </div>
      )}
    </div>
  )
}
