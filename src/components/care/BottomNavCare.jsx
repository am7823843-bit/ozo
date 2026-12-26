import React, { useState, useEffect, useRef } from 'react'
import { NavLink, useLocation, Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  Stethoscope, 
  Pill, 
  Search,
  Calendar, 
  Activity, 
  User, 
  ChevronRight,
  PhoneCall,
  X
} from 'lucide-react'
import { useAuthStore } from '../../stores/authStore'
import { useCareStore } from '../../stores/careStore'
import { useLocationStore } from '../../stores/locationStore'
import { CARE_MEDICINES_ENABLED } from '../../config/careConfig'
import { getCareHomePath, isSarthiHost } from '../../config/brandConfig'
import { CARE_SPECIALTIES } from '../../utils/careIcons'
import { prefetchRoute } from '../../utils/routePrefetch'
import { isAppointmentActive, isAppointmentToday } from '../../utils/careAppointmentUtils'

export default function BottomNavCare() {
  const location = useLocation()
  const navigate = useNavigate()
  const { isAuthenticated } = useAuthStore()
  const { myAppointments, doctors, fetchDoctors, searchQuery, setSearchQuery, setSelectedSpecialty } = useCareStore()
  const { addressDetails, nearestCity } = useLocationStore()
  const activeCityName = addressDetails?.city || nearestCity?.name || 'Aurangabad'
  const [showEmergencyModal, setShowEmergencyModal] = useState(false)
  const [showSearchModal, setShowSearchModal] = useState(false)
  const [localSearch, setLocalSearch] = useState(searchQuery || '')
  const searchInputRef = useRef(null)
  const [, setTick] = useState(0)
  const [dismissedTokens, setDismissedTokens] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('ozo_dismissed_token_banners') || '[]')
    } catch {
      return []
    }
  })

  // Periodically check every 30s so banner auto-hides as soon as slot or time is over
  useEffect(() => {
    const timer = setInterval(() => {
      setTick(t => t + 1)
    }, 30000)
    return () => clearInterval(timer)
  }, [])

  const handleDismissTokenBanner = (e, appointmentId) => {
    e.preventDefault()
    e.stopPropagation()
    if (!appointmentId) return
    setDismissedTokens(prev => {
      if (prev.includes(appointmentId)) return prev
      const next = [...prev, appointmentId]
      try {
        sessionStorage.setItem('ozo_dismissed_token_banners', JSON.stringify(next))
      } catch {}
      return next
    })
  }

  // Active appointments: strictly filter out any appointments whose slot or date is over
  const activeAppointments = myAppointments?.filter(isAppointmentActive) || []
  const activeTokensCount = activeAppointments.length

  // For the banner, prioritize today's active live token
  const todayActive = activeAppointments.find(isAppointmentToday)
  const latestActiveAppointment = todayActive || activeAppointments[0] || null

  const careHomePath = getCareHomePath()
  const isSarthi = isSarthiHost()

  const isCurrentPath = (path) => {
    const current = location.pathname
    if (path === careHomePath) {
      return (isSarthi && current === '/') || current === '/care' || current.startsWith('/doctors') || current.startsWith('/care/doctor') || current.startsWith('/care/book') || current.startsWith('/book')
    }
    if (path === '/care/order-medicines') {
      return current.startsWith('/care/order-medicines')
    }
    if (path === '/care/my-appointments') {
      return current.startsWith('/care/my-appointments') || current.startsWith('/care/appointments')
    }
    if (path === '/profile' || path === '/auth') {
      return current.startsWith('/profile') || current.startsWith('/auth')
    }
    return current === path
  }

  const isDismissed = latestActiveAppointment && dismissedTokens.includes(latestActiveAppointment.id)

  const shouldShowTokenBanner = latestActiveAppointment && 
    !isDismissed &&
    !location.pathname.startsWith('/care/my-appointments') &&
    !location.pathname.startsWith('/care/appointments') &&
    !location.pathname.startsWith('/care/book-appointment')

  useEffect(() => {
    if (showSearchModal) {
      setLocalSearch(searchQuery || '')
      if (!doctors || doctors.length === 0) {
        fetchDoctors()
      }
      setTimeout(() => searchInputRef.current?.focus(), 80)
    }
  }, [showSearchModal])

  const handleOpenSearchResultDoctor = (docId) => {
    setShowSearchModal(false)
    navigate(`/care/doctor/${docId}`)
  }

  const handleApplySpecialty = (slug) => {
    setSelectedSpecialty(slug)
    setShowSearchModal(false)
    if (location.pathname !== careHomePath) {
      navigate(careHomePath)
    }
    setTimeout(() => {
      document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' })
    }, 120)
  }

  const handleSubmitBottomSearch = (e) => {
    e.preventDefault()
    setSearchQuery(localSearch.trim())
    setShowSearchModal(false)
    if (location.pathname !== careHomePath) {
      navigate(careHomePath)
    }
    setTimeout(() => {
      document.getElementById('doctors-section')?.scrollIntoView({ behavior: 'smooth' })
    }, 120)
  }

  const matchingDoctors = (doctors || []).filter((doc) => {
    const q = localSearch.trim().toLowerCase()
    if (!q) return true
    return (
      doc.full_name?.toLowerCase().includes(q) ||
      doc.clinic_name?.toLowerCase().includes(q) ||
      doc.qualification?.toLowerCase().includes(q) ||
      doc.specialty_slug?.toLowerCase().includes(q) ||
      doc.city?.toLowerCase().includes(q)
    )
  }).slice(0, 5)

  const navItems = [
    {
      id: 'doctors',
      label: 'Doctors',
      path: careHomePath,
      icon: Stethoscope,
      activeColor: 'text-emerald-600 dark:text-emerald-400',
      activeGlow: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
    },
    CARE_MEDICINES_ENABLED
      ? {
          id: 'medicines',
          label: 'Medicines',
          path: '/care/order-medicines',
          icon: Pill,
          activeColor: 'text-teal-600 dark:text-teal-400',
          activeGlow: 'bg-teal-500/10 text-teal-600 dark:text-teal-400'
        }
      : {
          id: 'search',
          label: 'Search',
          isSearch: true,
          action: () => setShowSearchModal(true),
          icon: Search
        },
    {
      id: 'tokens',
      label: 'Tokens',
      path: '/care/my-appointments',
      icon: Calendar,
      badge: activeTokensCount,
      activeColor: 'text-emerald-600 dark:text-emerald-400',
      activeGlow: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
    },
    {
      id: 'emergency',
      label: '24x7 Help',
      action: () => setShowEmergencyModal(true),
      icon: Activity,
      isEmergency: true
    },
    {
      id: 'profile',
      label: isAuthenticated ? 'Profile' : 'Login',
      path: isAuthenticated ? '/profile' : '/auth',
      icon: User,
      activeColor: 'text-emerald-600 dark:text-emerald-400',
      activeGlow: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
    }
  ]

  return (
    <>
      {/* Floating Active OPD Token Notification Banner */}
      <AnimatePresence>
        {shouldShowTokenBanner && (
          <motion.div
            key="care-token-banner"
            initial={{ opacity: 0, y: 30, scale: 0.95, x: '-50%' }}
            animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
            exit={{ opacity: 0, y: 30, scale: 0.95, x: '-50%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="fixed bottom-[calc(84px+env(safe-area-inset-bottom,0px))] left-1/2 w-max max-w-[calc(100%-1.5rem)] z-50 select-none"
          >
            <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-slate-900/95 dark:bg-[#121820]/95 text-white backdrop-blur-md shadow-2xl border border-emerald-500/40 hover:border-emerald-500 transition-all group">
              <Link
                to="/care/my-appointments"
                className="flex items-center gap-2.5 min-w-0"
              >
                <div className="w-7 h-7 rounded-full bg-emerald-500 text-white flex items-center justify-center font-display font-black text-xs shrink-0 shadow-sm animate-pulse">
                  #{latestActiveAppointment.token_number || '1'}
                </div>

                <div className="text-left pr-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    <p className="text-[11px] font-display font-black leading-tight text-white truncate">
                      {isAppointmentToday(latestActiveAppointment) ? 'Live Token Confirmed' : 'Upcoming Token'}
                    </p>
                  </div>
                  <p className="text-[10px] text-slate-300 font-sans truncate max-w-[170px]">
                    {latestActiveAppointment.time_slot || 'In Clinic Queue'}
                  </p>
                </div>

                <div className="w-6 h-6 rounded-full bg-white/10 group-hover:bg-emerald-500 transition-colors flex items-center justify-center shrink-0">
                  <ChevronRight size={13} className="text-white" />
                </div>
              </Link>

              <button
                type="button"
                onClick={(e) => handleDismissTokenBanner(e, latestActiveAppointment.id)}
                className="w-5 h-5 rounded-full bg-white/5 hover:bg-white/20 text-slate-400 hover:text-white flex items-center justify-center transition-colors shrink-0 ml-1"
                title="Dismiss"
                aria-label="Dismiss banner"
              >
                <X size={11} />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Bottom Navigation Bar */}
      <nav 
        className="fixed bottom-0 left-0 right-0 z-50 md:hidden backdrop-blur-md bg-white/95 dark:bg-[#0c1015]/95 border-t border-slate-200/90 dark:border-white/10 shadow-[0_-8px_30px_rgba(0,0,0,0.08)] transition-colors duration-200 select-none"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="flex items-center justify-around h-16 px-1">
          {navItems.map((item) => {
            if (item.action) {
              const isEmergencyBtn = Boolean(item.isEmergency)
              const isSearchActive = item.isSearch && showSearchModal
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className={`flex flex-col items-center justify-center py-1.5 px-2.5 outline-none transition-all duration-150 group cursor-pointer ${
                    isEmergencyBtn
                      ? 'text-rose-500 dark:text-rose-400'
                      : isSearchActive
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-white'
                  }`}
                  aria-label={item.label}
                >
                  <motion.div
                    whileTap={{ scale: 0.9 }}
                    className="relative flex flex-col items-center justify-center gap-0.5"
                  >
                    {isEmergencyBtn ? (
                      <div className="w-8 h-8 rounded-full bg-rose-500/10 group-hover:bg-rose-500/20 flex items-center justify-center transition-colors">
                        <item.icon size={16} className="animate-pulse" />
                      </div>
                    ) : (
                      <div className={`relative p-1 rounded-xl transition-all ${isSearchActive ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : ''}`}>
                        <item.icon size={19} strokeWidth={isSearchActive ? 2.5 : 2} />
                      </div>
                    )}
                    <span className={`text-[9.5px] font-display leading-tight tracking-tight ${
                      isEmergencyBtn || isSearchActive ? 'font-black' : 'font-medium'
                    }`}>
                      {item.label}
                    </span>
                  </motion.div>
                </button>
              )
            }

            const active = isCurrentPath(item.path)
            const Icon = item.icon

            return (
              <NavLink
                key={item.id}
                to={item.path}
                onMouseEnter={() => prefetchRoute(item.path)}
                onTouchStart={() => prefetchRoute(item.path)}
                className={`flex flex-col items-center justify-center py-1.5 px-2.5 outline-none transition-all duration-150 ${
                  active 
                    ? item.activeColor 
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-800 dark:hover:text-white'
                }`}
              >
                <motion.div
                  whileTap={{ scale: 0.9 }}
                  className="relative flex flex-col items-center justify-center gap-0.5"
                >
                  <div className={`relative p-1 rounded-xl transition-all ${active ? item.activeGlow : ''}`}>
                    <Icon size={19} strokeWidth={active ? 2.5 : 2} />

                    {/* Active tokens count badge */}
                    {item.badge > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-emerald-600 text-white font-display font-black text-[9px] flex items-center justify-center shadow-sm animate-pulse">
                        {item.badge}
                      </span>
                    )}
                  </div>

                  <span className={`text-[9.5px] font-display leading-tight tracking-tight ${
                    active ? 'font-black' : 'font-medium'
                  }`}>
                    {item.label}
                  </span>

                  {/* Active Indicator Underline Dot */}
                  {active && (
                    <motion.span
                      layoutId="activeCareBottomTab"
                      className="w-1.5 h-1 rounded-full bg-emerald-500 mt-0.5"
                      transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                    />
                  )}
                </motion.div>
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Bottom Nav Search Doctors & Specialties Sheet */}
      <AnimatePresence>
        {showSearchModal && (
          <div
            onClick={() => setShowSearchModal(false)}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              className="bg-white dark:bg-[#121820] rounded-t-3xl sm:rounded-3xl max-w-md w-full border border-slate-200 dark:border-white/10 shadow-2xl p-5 font-sans space-y-4 max-h-[82vh] flex flex-col"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Search size={16} className="text-emerald-500" />
                  <h3 className="font-display font-black text-base text-slate-900 dark:text-white">
                    Search Doctors &amp; Specialties
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSearchModal(false)}
                  className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  aria-label="Close search"
                >
                  <X size={18} />
                </button>
              </div>

              <form onSubmit={handleSubmitBottomSearch} className="relative">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-emerald-500 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Doctor name, clinic, fever, skin..."
                  className="w-full pl-10 pr-20 py-3 bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-2xl text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Go
                </button>
              </form>

              <div className="overflow-y-auto space-y-4 pr-0.5">
                {matchingDoctors.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="text-[10px] font-display font-black uppercase tracking-wider text-slate-400 block">
                      Matching Doctors
                    </span>
                    {matchingDoctors.map((doc) => (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() => handleOpenSearchResultDoctor(doc.id)}
                        className="w-full p-2.5 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3 text-left cursor-pointer transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {doc.full_name?.startsWith('Dr.') ? doc.full_name : `Dr. ${doc.full_name}`}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {doc.qualification || 'RMP'} • {doc.clinic_name || doc.city || activeCityName}
                          </p>
                        </div>
                        <ChevronRight size={15} className="text-emerald-500 shrink-0" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="space-y-2">
                  <span className="text-[10px] font-display font-black uppercase tracking-wider text-slate-400 block">
                    Quick Specialties
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {CARE_SPECIALTIES.slice(0, 8).map((spec) => (
                      <button
                        key={spec.slug}
                        type="button"
                        onClick={() => handleApplySpecialty(spec.slug)}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-emerald-500/15 hover:text-emerald-600 dark:hover:text-emerald-300 border border-slate-200/70 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {spec.title}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Emergency Assistance Modal (Shared for mobile) */}
      <AnimatePresence>
        {showEmergencyModal && (
          <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="bg-white dark:bg-[#121820] rounded-3xl max-w-sm w-full border border-slate-200 dark:border-white/10 shadow-2xl p-6 text-center font-sans space-y-4"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-white/5">
                <span className="text-[10px] font-display font-black uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                  <Activity size={13} className="animate-pulse" />
                  24x7 Emergency Help
                </span>
                <button
                  onClick={() => setShowEmergencyModal(false)}
                  className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="w-14 h-14 rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 mx-auto flex items-center justify-center shadow-inner">
                <PhoneCall size={26} className="animate-pulse" />
              </div>

              <div>
                <h3 className="font-display font-black text-lg text-slate-900 dark:text-white">
                  Immediate Emergency Dial
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  For critical emergencies, accidents, or urgent medical transport in {activeCityName}:
                </p>
              </div>

              <div className="space-y-2 pt-1 font-display">
                <a
                  href="tel:108"
                  className="w-full py-3 px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-950/20 active:scale-95 transition-all"
                >
                  <PhoneCall size={16} />
                  <span>Call Govt Ambulance (108)</span>
                </a>

                <a
                  href="tel:112"
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 active:scale-95 transition-all"
                >
                  <span>National Emergency (112)</span>
                </a>
              </div>

              <button
                type="button"
                onClick={() => setShowEmergencyModal(false)}
                className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 font-semibold pt-1"
              >
                Close Emergency Notice
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  )
}
