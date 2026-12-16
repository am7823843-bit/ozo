import React, { useMemo, useState } from 'react'
import {
  Phone,
  CheckCircle2,
  Lock,
  Sparkles,
  Calendar,
  Eye,
  EyeOff,
  Loader2,
  History,
  BarChart3,
  MessageSquare,
  Navigation,
  Users,
  Crown,
  Building2,
  MapPin,
  Percent,
  Camera,
  TrendingUp,
  Megaphone,
  ArrowRight
} from 'lucide-react'
import {
  hasActiveReceptionSubscription,
  getReceptionDaysRemaining
} from '../../../utils/receptionSubscription'

export default function ReceptionDeskSubscriptionCard({
  doctor,
  receptionConfig,
  subscriptionHistory = [],
  monthlyBookingCount = 0,
  doctorAnalytics = null,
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
  const features = receptionConfig?.features || {}
  const activePlans = (receptionConfig?.plans || []).filter((p) => p.enabled !== false)
  const paidHistory = (subscriptionHistory || []).filter((s) => s.payment_status === 'paid')

  const freeLimit = Number(features.free_tier_monthly_limit || 30)
  const quotaPct = Math.min(100, Math.round((monthlyBookingCount / Math.max(1, freeLimit)) * 100))

  // Compute monthly unit baseline so multi-month plans show authentic savings %
  const monthlyPriceBaseline = useMemo(() => {
    const monthly = activePlans.find((p) => p.id === 'monthly' || Number(p.duration_days) === 30)
    if (!monthly || !Number(monthly.price)) return null
    return Number(monthly.price) / Math.max(1, Number(monthly.duration_days || 30))
  }, [activePlans])

  // Compact icon-led perk cards driven strictly by Admin clinic_pro_features toggles
  const perkCards = useMemo(() => {
    const cards = []
    if (features.require_pro_for_in_clinic !== false) {
      cards.push({
        icon: Building2,
        tone: 'text-emerald-500 bg-emerald-500/12',
        title: 'In-Clinic OPD Tokens',
        desc: 'Accept walk-in OPD + Video calls'
      })
    }
    if (features.pro_address_map_enabled !== false) {
      cards.push({
        icon: MapPin,
        tone: 'text-teal-500 bg-teal-500/12',
        title: 'Address & Google Maps',
        desc: 'Exact street pin & 1-tap directions'
      })
    }
    if (features.pro_contact_buttons_enabled !== false) {
      cards.push({
        icon: Phone,
        tone: 'text-sky-500 bg-sky-500/12',
        title: 'Call & WhatsApp Desk',
        desc: 'Direct patient reception buttons'
      })
    }
    if (features.pro_reduced_commission_enabled !== false) {
      cards.push({
        icon: Percent,
        tone: 'text-purple-500 bg-purple-500/12',
        title: `Lower ${Number(features.pro_commission_pct ?? 12)}% Commission`,
        desc: 'Keep more of every online booking'
      })
    }
    if (features.free_tier_quota_enabled !== false) {
      cards.push({
        icon: Users,
        tone: 'text-amber-500 bg-amber-500/12',
        title: 'Unlimited Bookings',
        desc: `Removes ${freeLimit}/month free booking cap`
      })
    }
    if (features.pro_clinic_gallery_enabled !== false || features.pro_rx_branding_enabled !== false) {
      cards.push({
        icon: Camera,
        tone: 'text-pink-500 bg-pink-500/12',
        title: 'Clinic Photos & Rx Logo',
        desc: '4 photos + Clinic Logo & QR on Rx'
      })
    }
    if (features.pro_priority_listing_enabled !== false || features.pro_analytics_enabled !== false) {
      cards.push({
        icon: TrendingUp,
        tone: 'text-cyan-500 bg-cyan-500/12',
        title: 'Top Rank & Lead Stats',
        desc: 'Priority search placement + insights'
      })
    }
    if (features.pro_clinic_notice_enabled !== false && cards.length < 6) {
      cards.push({
        icon: Megaphone,
        tone: 'text-orange-500 bg-orange-500/12',
        title: 'Clinic Notice Banner',
        desc: 'Highlight camps & OPD announcements'
      })
    }
    return cards.slice(0, 6)
  }, [features, freeLimit])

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
    <div className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 dark:from-[#0b1f1c] dark:via-[#101318] dark:to-[#121622] p-5 sm:p-6 shadow-sm space-y-5">
      {/* Subtle Decorative Glow */}
      <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-emerald-500/15 blur-3xl" />

      {/* Header Row */}
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-sm ${
            isActive
              ? 'bg-gradient-to-br from-emerald-500 to-teal-600 text-white'
              : 'bg-gradient-to-br from-amber-500/20 to-emerald-500/20 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
          }`}>
            {isActive ? <Crown size={20} /> : <Sparkles size={20} />}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-base sm:text-lg font-black tracking-tight text-gray-900 dark:text-white">
                OzoCare Clinic Pro
              </h4>
              {isActive ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 size={11} /> PRO ACTIVE • {daysLeft}d left
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <Lock size={10} /> Free Video-Only Mode
                </span>
              )}
            </div>
            <p className="text-xs text-gray-600 dark:text-gray-400 mt-1 leading-relaxed max-w-xl">
              {isActive
                ? 'Clinic OPD booking, public street address, map pin, gallery, and Pro perks are active on your profile.'
                : 'Currently accepting Video Consultations only. Unlock In-Clinic OPD tokens, public address, direct calls, and lower commission.'}
            </p>
          </div>
        </div>

        {isActive ? (
          <button
            type="button"
            disabled={togglingShow}
            onClick={handleToggleVisibility}
            className={`px-4 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 border cursor-pointer transition-all shrink-0 self-start sm:self-center ${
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
            <span>{isVisible ? 'Clinic Contact: Visible' : 'Clinic Contact: Hidden'}</span>
          </button>
        ) : features.pro_reduced_commission_enabled !== false ? (
          <div className="shrink-0 self-start sm:self-center px-3.5 py-2 rounded-2xl bg-purple-500/12 border border-purple-500/25 text-right">
            <span className="text-[10px] font-black uppercase tracking-wider text-purple-600 dark:text-purple-300 block">
              Pro Commission Rate
            </span>
            <span className="text-sm font-black text-gray-900 dark:text-white">
              Only {Number(features.pro_commission_pct ?? 12)}% cut
            </span>
          </div>
        ) : null}
      </div>

      {/* Free Quota Bar OR Active Pro Lead Analytics */}
      {!isActive && features.free_tier_quota_enabled && (
        <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-black/30 border border-gray-200/80 dark:border-white/10 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-gray-700 dark:text-gray-200 flex items-center gap-1.5">
              <Users size={13} className="text-amber-500" />
              Monthly Free Booking Limit
            </span>
            <span className={`font-mono font-black ${monthlyBookingCount >= freeLimit ? 'text-rose-500' : 'text-amber-600 dark:text-amber-400'}`}>
              {monthlyBookingCount} / {freeLimit} used • Pro = Unlimited
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-gray-200 dark:bg-white/10 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${monthlyBookingCount >= freeLimit ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-emerald-500'}`}
              style={{ width: `${Math.max(quotaPct, 3)}%` }}
            />
          </div>
        </div>
      )}

      {isActive && features.pro_analytics_enabled && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {[
            { label: 'Profile Views', val: doctorAnalytics?.profile_views || 0, icon: Eye, cls: 'text-sky-500 bg-sky-500/12' },
            { label: 'Call Clicks', val: doctorAnalytics?.call_clicks || 0, icon: Phone, cls: 'text-emerald-500 bg-emerald-500/12' },
            { label: 'WhatsApp Leads', val: doctorAnalytics?.whatsapp_clicks || 0, icon: MessageSquare, cls: 'text-teal-500 bg-teal-500/12' },
            { label: 'Map Directions', val: doctorAnalytics?.directions_clicks || 0, icon: Navigation, cls: 'text-purple-500 bg-purple-500/12' }
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <div
                key={stat.label}
                className="p-3 rounded-2xl bg-white/80 dark:bg-black/30 border border-gray-200/80 dark:border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-bold text-gray-400 uppercase block truncate">{stat.label}</span>
                  <span className="text-lg font-black text-gray-900 dark:text-white">{stat.val}</span>
                </div>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${stat.cls}`}>
                  <Icon size={15} />
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Icon-Led Pro Feature Cards (replaces dense text list) */}
      {(!isActive || showPlansDrawer) && perkCards.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {perkCards.map((perk) => {
            const Icon = perk.icon
            return (
              <div
                key={perk.title}
                className="flex items-start gap-2.5 p-3 rounded-2xl bg-white/75 dark:bg-white/[0.035] border border-gray-200/70 dark:border-white/[0.08] backdrop-blur-xs"
              >
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${perk.tone}`}>
                  <Icon size={15} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-black text-gray-900 dark:text-white leading-tight">
                    {perk.title}
                  </p>
                  <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-snug mt-0.5">
                    {perk.desc}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Active Summary Strip */}
      {isActive && (
        <div className="p-3.5 rounded-2xl bg-white/80 dark:bg-black/30 border border-emerald-500/20 flex flex-wrap items-center justify-between gap-3 text-xs">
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
            {features.pro_reduced_commission_enabled && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-purple-500/15 text-purple-600 dark:text-purple-300 font-black text-[11px]">
                <BarChart3 size={11} /> Platform Cut: {doctor.commission_pct ?? features.pro_commission_pct}%
              </span>
            )}
            {!doctor?.phone && (
              <span className="text-amber-600 dark:text-amber-400 font-bold">
                Add Contact Phone &amp; Save to show Call/WhatsApp
              </span>
            )}
          </div>

          {addonEnabled && activePlans.length > 0 && (
            <button
              type="button"
              onClick={() => setShowPlansDrawer((v) => !v)}
              className="text-xs font-black text-teal-600 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {showPlansDrawer ? 'Hide Renewal Plans' : '+ Extend / Renew Pro'}
            </button>
          )}
        </div>
      )}

      {/* Unique 3-Tier Pricing Grid */}
      {(!isActive || showPlansDrawer) && (
        addonEnabled && activePlans.length > 0 ? (
          <div className="space-y-3">
            {isActive && (
              <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
                Renewing now stacks full days onto your remaining {daysLeft} days automatically.
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {activePlans.map((plan) => {
                const isBusy = submittingPlanId === plan.id
                const isPopular = plan.id === 'quarterly'
                const isAnnual = plan.id === 'yearly'
                const days = Math.max(1, Number(plan.duration_days || 30))
                const price = Number(plan.price || 0)
                const perMonth = days >= 60 ? Math.round((price / days) * 30) : null
                const savingsPct =
                  monthlyPriceBaseline && days > 30
                    ? Math.round((1 - price / (monthlyPriceBaseline * days)) * 100)
                    : 0

                return (
                  <div
                    key={plan.id}
                    className={`relative overflow-hidden p-4 rounded-2xl border flex flex-col justify-between gap-4 transition-all ${
                      isPopular
                        ? 'bg-gradient-to-b from-emerald-500/[0.12] to-white dark:from-emerald-500/[0.12] dark:to-[#13181b] border-emerald-500 shadow-lg shadow-emerald-500/10 ring-1 ring-emerald-500/30'
                        : isAnnual
                        ? 'bg-gradient-to-b from-amber-500/[0.08] to-white dark:from-amber-500/[0.08] dark:to-[#14161c] border-amber-500/40'
                        : 'bg-white/95 dark:bg-[#14171d] border-gray-200 dark:border-white/10'
                    }`}
                  >
                    {/* Top Accent Stripe */}
                    <div
                      className={`absolute top-0 inset-x-0 h-1 ${
                        isPopular
                          ? 'bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-500'
                          : isAnnual
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                          : 'bg-gray-200 dark:bg-white/10'
                      }`}
                    />

                    <div className="pt-1 space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                          isPopular
                            ? 'bg-emerald-500 text-white'
                            : isAnnual
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            : 'bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300'
                        }`}>
                          {isPopular && <Crown size={10} />}
                          {plan.badge || plan.id}
                        </span>
                        {savingsPct >= 5 ? (
                          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                            Save {savingsPct}%
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-gray-400">{days} Days</span>
                        )}
                      </div>

                      <div>
                        <h5 className="text-sm font-black text-gray-900 dark:text-white">
                          {plan.name}
                        </h5>
                        <div className="flex items-baseline gap-1.5 mt-1">
                          <span className="text-2xl font-black text-gray-900 dark:text-white">
                            ₹{price.toLocaleString('en-IN')}
                          </span>
                          <span className="text-xs font-semibold text-gray-400">/ {days}d</span>
                        </div>
                        <p className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 mt-0.5">
                          {perMonth ? `Just ₹${perMonth.toLocaleString('en-IN')}/month` : `~₹${Math.round(price / days)}/day`}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(submittingPlanId) || price < 1}
                      onClick={() => handleBuy(plan.id)}
                      className={`w-full py-2.5 px-3 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer transition-all disabled:opacity-50 ${
                        isPopular
                          ? 'bg-gradient-to-r from-emerald-500 to-teal-600 hover:brightness-110 text-white shadow-md shadow-emerald-600/20'
                          : isAnnual
                          ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-white shadow-sm'
                          : 'bg-gray-900 hover:bg-gray-800 dark:bg-white/10 dark:hover:bg-white/20 text-white'
                      }`}
                    >
                      {isBusy ? (
                        <>
                          <Loader2 size={13} className="animate-spin" />
                          <span>Opening Checkout...</span>
                        </>
                      ) : (
                        <>
                          <span>{isActive ? `Extend ₹${price}` : `Unlock Pro ₹${price}`}</span>
                          <ArrowRight size={13} />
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
            Clinic Pro subscription plans are currently paused by Admin.
          </div>
        )
      )}

      {/* Invoice History Footer */}
      {paidHistory.length > 0 && (
        <div className="pt-2.5 border-t border-emerald-500/15 flex items-center justify-between gap-2 flex-wrap text-[11px] text-gray-500 dark:text-gray-400">
          <span className="inline-flex items-center gap-1.5 font-bold">
            <History size={12} className="text-emerald-500" />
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
