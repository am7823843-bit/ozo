import { Outlet, NavLink, useNavigate, useLocation } from 'react-router-dom'
import OzoLogo from '../components/OzoLogo'
import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Home,
  LayoutDashboard,
  Package,
  ShoppingBag,
  Tag,
  Users,
  LogOut,
  Menu,
  X,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Settings,
  Bell,
  TrendingUp,
  DollarSign,
  Calendar,
  Sun,
  Moon,
  ClipboardCheck,
  Terminal,
  MessageSquare,
  MapPin,
  Globe,
  Star,
  Bike,
  Database,
  Newspaper,
  Coins,
  Store,
  Smartphone,
  AlertOctagon,
  Wrench,
  Megaphone,
  Stethoscope,
  Pill,
  Palette
} from 'lucide-react'
import { useAuthStore } from '../stores/authStore'
import { useThemeStore } from '../stores/themeStore'
import { useAdminIndicatorStore } from '../stores/adminIndicatorStore'
import { useCartStore } from '../stores/cartStore'
import toast from 'react-hot-toast'
import UserAvatar from '../components/UserAvatar'
import AdminLockScreen from '../components/AdminLockScreen'
import AdminSmartSearch from '../components/admin/AdminSmartSearch'
import { supabase } from '../lib/supabase'
 
const AdminLayout = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isMobile, setIsMobile] = useState(false)
  const { user, profile, signOut } = useAuthStore()
  const { theme, toggleTheme } = useThemeStore()
  const { badges, todayStats, startSubscribing, stopSubscribing, markAsSeen } = useAdminIndicatorStore()
  const servicesConfig = useCartStore(state => state.servicesConfig)
  const navigate = useNavigate()
  const location = useLocation()

  useEffect(() => {
    useCartStore.getState().fetchSettings().catch(() => {})
  }, [])

  const isSuperAdmin = profile?.isSuperAdmin
  const isCityManager = profile?.isCityManager
  const isMartOwner = profile?.isMartOwner

  const [collapsedGroups, setCollapsedGroups] = useState({
    'Developer Tools': true
  })

  const toggleGroup = (title) => {
    setCollapsedGroups(prev => ({
      ...prev,
      [title]: !prev[title]
    }))
  }

  const dashboardItem = {
    icon: LayoutDashboard,
    label: 'Dashboard',
    path: '/admin',
    color: 'text-purple-600 dark:text-purple-400',
    bgColor: 'bg-purple-100 dark:bg-purple-950/30',
  }

  const navGroups = [
    {
      title: 'Catalog',
      items: [
        {
          icon: Package,
          label: 'Products',
          path: '/admin/products',
          color: 'text-blue-600 dark:text-blue-400',
          bgColor: 'bg-blue-100 dark:bg-blue-950/30',
        },
        {
          icon: Tag,
          label: 'Categories',
          path: '/admin/categories',
          color: 'text-green-600 dark:text-green-400',
          bgColor: 'bg-green-100 dark:bg-green-950/30',
        },
      ]
    },
    {
      title: 'Orders & Delivery',
      items: [
        {
          icon: ShoppingBag,
          label: 'Orders',
          path: '/admin/orders',
          color: 'text-orange-600 dark:text-orange-400',
          bgColor: 'bg-orange-100 dark:bg-orange-950/30',
        },
        {
          icon: Bike,
          label: 'Rider Settings',
          path: '/admin/riders',
          color: 'text-emerald-500 dark:text-blue-500',
          bgColor: 'bg-emerald-100 dark:bg-emerald-950/30',
        },
      ]
    },
    {
      title: 'Marts & Cities',
      items: [
        {
          icon: MapPin,
          label: 'Cities',
          path: '/admin/cities',
          color: 'text-teal-600 dark:text-teal-400',
          bgColor: 'bg-teal-100 dark:bg-teal-950/30',
        },
        {
          icon: Store,
          label: 'Mart Settings',
          path: '/admin/marts',
          color: 'text-rose-500 dark:text-[#FF4A70]',
          bgColor: 'bg-rose-100 dark:bg-rose-950/30',
        },
        ...(servicesConfig?.show_in_admin !== false ? [
          {
            icon: Wrench,
            label: 'Services Manager',
            path: '/admin/services',
            color: 'text-sky-500 dark:text-sky-400',
            bgColor: 'bg-sky-100 dark:bg-sky-950/30',
          }
        ] : []),
      ]
    },
    {
      title: 'OzoCare Healthcare',
      items: [
        {
          icon: TrendingUp,
          label: 'Care Earnings',
          path: '/admin/care/earnings',
          color: 'text-emerald-600 dark:text-emerald-400',
          bgColor: 'bg-emerald-100 dark:bg-emerald-950/30',
        },
        {
          icon: Stethoscope,
          label: 'Care Doctors',
          path: '/admin/care/doctors',
          color: 'text-emerald-600 dark:text-emerald-400',
          bgColor: 'bg-emerald-100 dark:bg-emerald-950/30',
        },
        {
          icon: Calendar,
          label: 'Care Appointments',
          path: '/admin/care/appointments',
          color: 'text-sky-600 dark:text-sky-400',
          bgColor: 'bg-sky-100 dark:bg-sky-950/30',
        },
        {
          icon: Pill,
          label: 'Care Pharmacies',
          path: '/admin/care/pharmacies',
          color: 'text-purple-600 dark:text-purple-400',
          bgColor: 'bg-purple-100 dark:bg-purple-950/30',
        },
        {
          icon: Palette,
          label: 'Care Theme & UI',
          path: '/admin/care/theme',
          color: 'text-teal-600 dark:text-teal-400',
          bgColor: 'bg-teal-100 dark:bg-teal-950/30',
        },
        {
          icon: DollarSign,
          label: 'Care Payouts',
          path: '/admin/care/payouts',
          color: 'text-amber-600 dark:text-amber-400',
          bgColor: 'bg-amber-100 dark:bg-amber-950/30',
        },
      ]
    },
    {
      title: 'Finance',
      items: [
        {
          icon: DollarSign,
          label: 'Mart Payouts',
          path: '/admin/marts/payouts',
          color: 'text-amber-500 dark:text-[#FFB800]',
          bgColor: 'bg-amber-100 dark:bg-amber-950/30',
        },
        {
          icon: Coins,
          label: 'Profit Optimizer',
          path: '/admin/profit-optimizer',
          color: 'text-emerald-600 dark:text-emerald-400',
          bgColor: 'bg-emerald-100 dark:bg-emerald-950/30',
        },
      ]
    },
    {
      title: 'Marketing',
      items: [
        {
          icon: DollarSign,
          label: 'Offers',
          path: '/admin/offers',
          color: 'text-red-600 dark:text-red-400',
          bgColor: 'bg-red-100 dark:bg-red-950/30',
        },
        {
          icon: Megaphone,
          label: 'City Ad Portal',
          path: '/admin/ads',
          color: 'text-amber-600 dark:text-amber-400',
          bgColor: 'bg-amber-100 dark:bg-amber-950/30',
        },
        {
          icon: Calendar,
          label: 'Festival Planner',
          path: '/admin/festivals',
          color: 'text-fuchsia-600 dark:text-fuchsia-400',
          bgColor: 'bg-fuchsia-100 dark:bg-fuchsia-950/30',
        },
      ]
    },
    {
      title: 'Customers & Support',
      items: [
        {
          icon: Users,
          label: 'Users',
          path: '/admin/users',
          color: 'text-indigo-600 dark:text-indigo-400',
          bgColor: 'bg-indigo-100 dark:bg-indigo-950/30',
        },
        {
          icon: ClipboardCheck,
          label: 'Requests',
          path: '/admin/requests',
          color: 'text-pink-600 dark:text-pink-400',
          bgColor: 'bg-pink-100 dark:bg-pink-950/30',
        },
        {
          icon: Star,
          label: 'Reviews',
          path: '/admin/reviews',
          color: 'text-yellow-600 dark:text-yellow-400',
          bgColor: 'bg-yellow-100 dark:bg-yellow-950/30',
        },
        {
          icon: MessageSquare,
          label: 'Support Messages',
          path: '/admin/messages',
          color: 'text-amber-600 dark:text-amber-400',
          bgColor: 'bg-amber-100 dark:bg-amber-950/30',
        },
      ]
    },
    {
      title: 'Content & SEO',
      items: [
        {
          icon: Newspaper,
          label: 'Blogs',
          path: '/admin/blog',
          color: 'text-sky-600 dark:text-sky-400',
          bgColor: 'bg-sky-100 dark:bg-sky-950/30',
        },
        {
          icon: Megaphone,
          label: 'Press & Milestones',
          path: '/admin/press',
          color: 'text-rose-600 dark:text-rose-400',
          bgColor: 'bg-rose-100 dark:bg-rose-950/30',
        },
        {
          icon: Globe,
          label: 'SEO Panel',
          path: '/admin/seo',
          color: 'text-emerald-600 dark:text-emerald-400',
          bgColor: 'bg-emerald-50 dark:bg-emerald-950/20',
        },
      ]
    },
    ...(isSuperAdmin ? [
      {
        title: 'Developer Tools',
        isDevTools: true,
        items: [
          {
            icon: Terminal,
            label: 'SQL Console',
            path: '/admin/sql',
            color: 'text-rose-600 dark:text-rose-400',
            bgColor: 'bg-rose-100 dark:bg-rose-950/30',
          },
          {
            icon: AlertOctagon,
            label: 'Diagnostics Logs',
            path: '/admin/errors',
            color: 'text-red-500 dark:text-red-400',
            bgColor: 'bg-red-100 dark:bg-red-950/20',
          },
          {
            icon: Database,
            label: 'Database Backup',
            path: '/admin/backup',
            color: 'text-amber-500 dark:text-amber-400',
            bgColor: 'bg-amber-100 dark:bg-amber-950/30',
          },
          {
            icon: Smartphone,
            label: 'Capture Sandbox',
            path: '/admin/phone-capture-sandbox',
            color: 'text-rose-600 dark:text-rose-400',
            bgColor: 'bg-rose-100/50 dark:bg-rose-950/20',
          },
        ]
      }
    ] : [])
  ]

  const filteredNavGroups = navGroups.map(group => ({
    ...group,
    items: group.items.filter(item => {
      if (isSuperAdmin) return true
      if (isCityManager) {
        return ['Products', 'Orders', 'Reviews', 'Rider Settings', 'Mart Settings'].includes(item.label)
      }
      if (isMartOwner) {
        return ['Products', 'Orders', 'Reviews'].includes(item.label)
      }
      return false
    })
  })).filter(group => group.items.length > 0)

  const [isUnlocked, setIsUnlocked] = useState(() => {
    if (typeof window !== 'undefined') {
      return !!(sessionStorage.getItem('ozo-admin-token') || localStorage.getItem('ozo-admin-token'))
    }
    return false
  })

  useEffect(() => {
    const handleExpired = () => {
      setIsUnlocked(false)
    }
    window.addEventListener('ozo-admin-session-expired', handleExpired)
    return () => window.removeEventListener('ozo-admin-session-expired', handleExpired)
  }, [])

  useEffect(() => {
    const verifyAdminSession = async () => {
      if (typeof window === 'undefined') return
      const token = sessionStorage.getItem('ozo-admin-token') || localStorage.getItem('ozo-admin-token')
      if (!token) {
        setIsUnlocked(false)
        return
      }

      try {
        const { data: isValid, error } = await supabase.rpc('is_admin')
        if (error || !isValid) {
          console.warn('[Admin Session] Invalid or expired admin token in database.')
          localStorage.removeItem('ozo-admin-token')
          sessionStorage.removeItem('ozo-admin-token')
          setIsUnlocked(false)
        } else {
          // Sync token between storages
          if (!sessionStorage.getItem('ozo-admin-token')) {
            sessionStorage.setItem('ozo-admin-token', token)
          }
          if (!localStorage.getItem('ozo-admin-token')) {
            localStorage.setItem('ozo-admin-token', token)
          }
        }
      } catch (err) {
        console.error('[Admin Session] Verification failed:', err)
      }
    }

    if (isUnlocked) {
      verifyAdminSession()
      
      // Set up periodic check every 5 minutes
      const interval = setInterval(verifyAdminSession, 5 * 60 * 1000)
      return () => clearInterval(interval)
    }
  }, [isUnlocked])

  useEffect(() => {
    const path = location.pathname
    if (path === '/admin/orders') {
      markAsSeen('orders')
    } else if (path === '/admin/users') {
      markAsSeen('users')
    } else if (path === '/admin/requests') {
      markAsSeen('requests')
    } else if (path === '/admin/reviews') {
      markAsSeen('reviews')
    } else if (path === '/admin/messages') {
      markAsSeen('messages')
    }
  }, [location.pathname, markAsSeen])

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 1024)
    }
    handleResize()
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  useEffect(() => {
    startSubscribing()
    return () => stopSubscribing()
  }, [startSubscribing, stopSubscribing])

  const getBadgeCount = (label) => {
    switch (label) {
      case 'Orders':
        return badges.orders
      case 'Users':
        return badges.users
      case 'Requests':
        return badges.requests
      case 'Reviews':
        return badges.reviews
      case 'Support Messages':
        return badges.messages
      case 'Care Doctors':
        return badges.careDoctors || 0
      case 'Care Appointments':
        return badges.careAppointments || 0
      case 'Care Pharmacies':
        return badges.carePharmacies || 0
      default:
        return 0
    }
  }

  const totalAlerts = badges.orders + badges.requests + badges.reviews + badges.messages

  const handleLogout = async () => {
    localStorage.removeItem('ozo-admin-token')
    sessionStorage.removeItem('ozo-admin-token')
    const result = await signOut()
    if (result.success) {
      navigate('/')
      toast.success('Logged out successfully')
    }
  }

  const sidebarVariants = {
    open: {
      x: 0,
      transition: {
        type: 'spring',
        stiffness: 300,
        damping: 30,
      },
    },
    closed: {
      x: '-100%',
      transition: {
        type: 'spring',
        stiffness: 300,
        damping: 30,
      },
    },
  }

  if (!isUnlocked) {
    return <AdminLockScreen onUnlock={() => setIsUnlocked(true)} />
  }

  return (
    <div className="h-screen w-screen bg-gray-50 dark:bg-[#0a0a0a] text-gray-900 dark:text-white flex overflow-hidden transition-colors duration-300 font-sans">
      {/* Overlay for mobile */}
      <AnimatePresence>
        {isSidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsSidebarOpen(false)}
            className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        variants={sidebarVariants}
        initial={isMobile ? "closed" : "open"}
        animate={isMobile ? (isSidebarOpen ? 'open' : 'closed') : 'open'}
        className="fixed inset-y-0 left-0 z-50 w-72 h-full bg-white dark:bg-[#0d0d0d] shadow-xl border-r border-transparent dark:border-white/5 lg:static lg:h-full lg:translate-x-0 lg:shadow-lg lg:border-r"
      >
        <div className="flex flex-col h-full">
          {/* Logo Section */}
          <div className="p-4 border-b border-gray-200 dark:border-white/5">
            <div className="flex items-center justify-between">
              <OzoLogo
                size="lg"
                admin={true}
                textClassName="text-xl"
                subText="Management Panel"
                subTextClassName="text-xs text-ozo-gray dark:text-gray-400 font-medium normal-case tracking-normal mt-0.5"
              />
              <button
                onClick={() => setIsSidebarOpen(false)}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-white/5 text-gray-500 dark:text-gray-400 lg:hidden"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Admin Info */}
          <div className="p-4 border-b border-gray-200 dark:border-white/5">
            <div className="flex items-center gap-3">
              <UserAvatar 
                profile={profile} 
                user={user} 
                className="w-10 h-10 rounded-full overflow-hidden bg-gradient-green text-white font-semibold flex items-center justify-center uppercase"
                imgClassName="w-full h-full object-cover"
              />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-gray-900 dark:text-white">{profile?.full_name || 'Admin'}</p>
                <p className="text-xs text-ozo-gray dark:text-gray-400">{isSuperAdmin ? 'Administrator' : 'City Manager'}</p>
              </div>
              <span className="px-2 py-1 bg-green-100 dark:bg-green-950/20 text-green-600 dark:text-green-400 text-xs rounded-full flex-shrink-0 font-bold">
                Active
              </span>
            </div>
          </div>

          {/* Scrollable Navigation */}
          <div className="flex-1 overflow-y-auto min-h-0 scrollbar-hide">
            <nav className="px-4 py-3 space-y-4">
              {/* Standalone Dashboard Link (Top of sidebar, no header) */}
              <NavLink
                to={dashboardItem.path}
                end={true}
                className={({ isActive }) =>
                  `group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all duration-200 ${
                    isActive
                      ? 'bg-gradient-ozo text-white shadow-ozo'
                      : 'hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 font-medium'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <div className={`p-1.5 rounded-lg transition-colors ${isActive ? 'bg-white/20' : dashboardItem.bgColor}`}>
                      <dashboardItem.icon className={`w-4.5 h-4.5 ${isActive ? 'text-white' : dashboardItem.color}`} />
                    </div>
                    <span className="font-bold text-sm">{dashboardItem.label}</span>
                    <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-0 group-hover:opacity-100 transition-opacity" />
                  </>
                )}
              </NavLink>

              <div className="h-px bg-gray-200/80 dark:bg-white/5 my-2" />

              {/* Grouped Categories */}
              {filteredNavGroups.map((group, groupIdx) => {
                const isCollapsed = !!collapsedGroups[group.title]

                return (
                  <div key={groupIdx} className="space-y-1">
                    {/* Collapsible Group Header */}
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.title)}
                      className="w-full px-3 py-1 flex items-center justify-between text-[10px] font-black tracking-widest text-gray-400 dark:text-zinc-500 uppercase select-none hover:text-gray-700 dark:hover:text-zinc-300 transition-colors group/header"
                    >
                      <span className="flex items-center gap-1.5">
                        {group.isDevTools && <Terminal size={12} className="text-rose-500" />}
                        {group.title}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-bold text-gray-400 dark:text-zinc-600 bg-gray-100 dark:bg-zinc-800/80 px-1.5 py-0.2 rounded">
                          {group.items.length}
                        </span>
                        {isCollapsed ? (
                          <ChevronDown size={12} className="transition-transform group-hover/header:scale-110" />
                        ) : (
                          <ChevronUp size={12} className="transition-transform group-hover/header:scale-110" />
                        )}
                      </div>
                    </button>

                    {/* Group Items */}
                    <AnimatePresence initial={false}>
                      {!isCollapsed && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="space-y-1 overflow-hidden"
                        >
                          {group.items.map((item) => {
                            const count = getBadgeCount(item.label)
                            return (
                              <NavLink
                                key={item.path}
                                to={item.path}
                                className={({ isActive }) =>
                                  `group flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl transition-all duration-200 ${
                                    isActive
                                      ? 'bg-gradient-ozo text-white shadow-ozo'
                                      : 'hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 font-medium'
                                  }`
                                }
                              >
                                {({ isActive }) => (
                                  <>
                                    <div className={`p-1.5 rounded-lg transition-colors ${isActive ? 'bg-white/20' : item.bgColor}`}>
                                      <item.icon className={`w-4 h-4 ${isActive ? 'text-white' : item.color}`} />
                                    </div>
                                    <span className="font-semibold text-xs">{item.label}</span>

                                    {count > 0 && (
                                      <motion.span
                                        initial={{ scale: 0.6, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        className={`ml-auto flex items-center justify-center h-5 min-w-[20px] px-1.5 text-[10px] font-black rounded-full transition-all duration-200 ${
                                          isActive
                                            ? 'bg-white text-ozo-red shadow-sm'
                                            : 'bg-red-500 text-white animate-pulse shadow-sm shadow-red-500/20'
                                        }`}
                                      >
                                        {count}
                                      </motion.span>
                                    )}

                                    <ChevronRight className={`w-3.5 h-3.5 transition-opacity ${count > 0 ? 'ml-1.5' : 'ml-auto'} opacity-0 group-hover:opacity-100`} />
                                  </>
                                )}
                              </NavLink>
                            )
                          })}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )
              })}
            </nav>
          </div>

          {/* Settings & Logout */}
          <div className="p-4 border-t border-gray-200 dark:border-white/5 space-y-1">
            <button
              onClick={() => navigate('/')}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 transition-all w-full text-left"
            >
              <Home className="w-4.5 h-4.5 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold text-sm">Go to Store</span>
            </button>
             {isSuperAdmin && (
              <button
                onClick={() => navigate('/admin/settings')}
                className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 transition-all w-full text-left"
              >
                <Settings className="w-4.5 h-4.5" />
                <span className="font-semibold text-sm">System Settings</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl hover:bg-red-50 dark:hover:bg-red-950/20 text-ozo-red transition-all w-full text-left"
            >
              <LogOut className="w-4.5 h-4.5" />
              <span className="font-semibold text-sm">Logout</span>
            </button>
          </div>
        </div>
      </motion.aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top Bar */}
        <header className="bg-white dark:bg-[#0d0d0d] shadow-sm border-b border-gray-200 dark:border-white/5 sticky top-0 z-30 transition-colors duration-300">
          <div className="px-3.5 sm:px-6 py-2.5 sm:py-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 sm:gap-4">
                <button
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-650 dark:text-gray-300 active:scale-95 transition-all lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>

                {/* Smart Omnisearch Bar */}
                <AdminSmartSearch
                  navGroups={filteredNavGroups}
                  dashboardItem={dashboardItem}
                  theme={theme}
                  toggleTheme={toggleTheme}
                  isSuperAdmin={isSuperAdmin}
                />
              </div>

              {/* Right Side Actions */}
              <div className="flex items-center gap-2 sm:gap-4">
                {/* Stats Cards */}
                <div className="hidden lg:flex items-center gap-4">
                  <div className="flex items-center gap-2 px-4 py-2 bg-green-50 dark:bg-green-950/20 rounded-lg">
                    <TrendingUp className="w-4 h-4 text-green-600 dark:text-green-400" />
                    <span className="text-sm font-semibold text-green-600 dark:text-green-400">₹{todayStats.sales.toLocaleString('en-IN')} Sales</span>
                  </div>
                  <div className="flex items-center gap-2 px-4 py-2 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                    <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-sm font-semibold text-blue-600 dark:text-blue-400">{todayStats.orders} {todayStats.orders === 1 ? 'Order' : 'Orders'}</span>
                  </div>
                </div>

                {/* Theme Toggle */}
                <button
                  onClick={toggleTheme}
                  className="p-2 sm:p-2.5 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 transition-all flex items-center justify-center active:scale-95"
                  aria-label="Toggle Theme"
                >
                  <AnimatePresence mode="wait">
                    {theme === 'light' ? (
                      <motion.div
                        key="moon"
                        initial={{ opacity: 0, rotate: -90, scale: 0.8 }}
                        animate={{ opacity: 1, rotate: 0, scale: 1 }}
                        exit={{ opacity: 0, rotate: 90, scale: 0.8 }}
                        transition={{ duration: 0.2 }}
                      >
                        <Moon size={19} />
                      </motion.div>
                    ) : (
                      <motion.div
                        key="sun"
                        initial={{ opacity: 0, rotate: 90, scale: 0.8 }}
                        animate={{ opacity: 1, rotate: 0, scale: 1 }}
                        exit={{ opacity: 0, rotate: -90, scale: 0.8 }}
                        transition={{ duration: 0.2 }}
                      >
                        <Sun size={19} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </button>

                {/* Notifications */}
                <button className="relative p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-ozo-gray dark:text-gray-400 active:scale-95 transition-all">
                  <Bell className="w-5 h-5" />
                  {totalAlerts > 0 ? (
                    <span className="absolute -top-1 -right-1 bg-ozo-red text-white text-[9px] font-black rounded-full h-4 min-w-[16px] px-1 flex items-center justify-center border-2 border-white dark:border-[#0d0d0d] animate-pulse">
                      {totalAlerts}
                    </span>
                  ) : (
                    <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-ozo-red rounded-full animate-pulse" />
                  )}
                </button>

                {/* Profile */}
                <div className="flex items-center gap-2.5 p-1 sm:px-3 sm:py-2 bg-gradient-ozo text-white rounded-xl shadow-sm">
                  <UserAvatar 
                    profile={profile} 
                    user={user} 
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-full overflow-hidden bg-white/20 text-white font-bold flex items-center justify-center text-xs uppercase"
                    imgClassName="w-full h-full object-cover"
                  />
                  <span className="text-sm font-medium hidden sm:block">{isSuperAdmin ? 'Admin' : 'City Manager'}</span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-3 sm:p-6 overflow-y-auto overflow-x-hidden max-w-full">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.25 }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>
    </div>
  )
}

export default AdminLayout