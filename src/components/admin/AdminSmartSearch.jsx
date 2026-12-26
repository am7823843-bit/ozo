import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search,
  X,
  Loader2,
  Package,
  ShoppingBag,
  Users,
  Stethoscope,
  Calendar,
  Tag,
  Store,
  ArrowRight,
  Sparkles,
  Sun,
  Moon,
  Clock,
  Home,
  Settings,
  Database
} from 'lucide-react'
import { supabaseAdmin } from '../../lib/supabase'

const ROUTE_KEYWORDS = {
  '/admin': ['dashboard', 'overview', 'home', 'stats', 'kpi', 'analytics'],
  '/admin/products': ['product', 'catalog', 'barcode', 'stock', 'mrp', 'price', 'inventory', 'item', 'mart'],
  '/admin/categories': ['category', 'categories', 'aisle', 'department'],
  '/admin/orders': ['order', 'orders', 'delivery', 'checkout', 'tracking', 'mart'],
  '/admin/riders': ['rider', 'captain', 'delivery partner', 'bike'],
  '/admin/cities': ['city', 'cities', 'location', 'serviceable', 'hub'],
  '/admin/marts': ['mart', 'store', 'shop', 'vendor', 'onboarding'],
  '/admin/services': ['service', 'technician', 'plumber', 'electrician', 'ac repair'],
  '/admin/care/doctors': ['care', 'doctor', 'doctors', 'nmc', 'imr', 'council', 'license', 'rmp', 'verify', 'clinic'],
  '/admin/care/appointments': ['care', 'appointment', 'appointments', 'booking', 'token', 'patient', 'teleconsult', 'rx'],
  '/admin/care/issues': ['care issue', 'patient issue', 'complaint', 'dispute', 'ticket', 'support', 'help'],
  '/admin/care/pharmacies': ['care', 'pharmacy', 'pharmacies', 'chemist', 'medicine', 'drug license', 'form 20', 'form 21'],
  '/admin/care/theme': ['care', 'theme', 'color', 'css', 'ui', 'design', 'preset'],
  '/admin/care/earnings': ['care', 'earnings', 'payments', 'orders', 'pending', 'paid', 'razorpay', 'cashfree', 'revenue', 'subscription'],
  '/admin/care/payouts': ['care', 'payout', 'doctor payout', 'settlement', 'utr', 'upi', 'bank', 'commission'],
  '/admin/marts/payouts': ['payout', 'settlement', 'finance', 'mart', 'money', 'earnings'],
  '/admin/profit-optimizer': ['profit', 'margin', 'optimizer', 'finance', 'pricing'],
  '/admin/offers': ['offer', 'coupon', 'discount', 'promo', 'code'],
  '/admin/ads': ['ad', 'ads', 'banner', 'campaign', 'city ad'],
  '/admin/festivals': ['festival', 'planner', 'seasonal', 'holiday'],
  '/admin/users': ['user', 'customer', 'account', 'phone', 'role', 'rbac'],
  '/admin/requests': ['request', 'return', 'refund', 'approval', 'application'],
  '/admin/reviews': ['review', 'rating', 'feedback', 'moderation'],
  '/admin/messages': ['support', 'message', 'ticket', 'chat', 'help'],
  '/admin/blog': ['blog', 'article', 'post', 'content'],
  '/admin/press': ['press', 'milestone', 'media', 'news'],
  '/admin/seo': ['seo', 'sitemap', 'google', 'index', 'meta'],
  '/admin/sql': ['sql', 'database', 'db', 'console', 'query', 'table', 'postgres'],
  '/admin/errors': ['error', 'log', 'diagnostics', 'bug', 'crash'],
  '/admin/backup': ['backup', 'export', 'database', 'dump'],
  '/admin/phone-capture-sandbox': ['capture', 'camera', 'barcode', 'sandbox', 'phone'],
  '/admin/settings': ['settings', 'system', 'config', 'password', 'lock']
}

const RECENT_SEARCHES_KEY = 'ozo_admin_recent_searches'

const sanitizeOrTerm = (raw) => raw.replace(/[,()%_\\']/g, ' ').replace(/\s+/g, ' ').trim()

export default function AdminSmartSearch({
  navGroups = [],
  dashboardItem,
  theme,
  toggleTheme,
  isSuperAdmin
}) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [isMobileModalOpen, setIsMobileModalOpen] = useState(false)
  const [isSearchingDb, setIsSearchingDb] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]')
    } catch {
      return []
    }
  })

  const [dbResults, setDbResults] = useState({
    products: [],
    orders: [],
    users: [],
    doctors: [],
    appointments: [],
    categories: [],
    marts: []
  })

  const containerRef = useRef(null)
  const inputRef = useRef(null)
  const mobileInputRef = useRef(null)
  const requestIdRef = useRef(0)

  const saveRecentSearch = useCallback((term) => {
    const cleaned = term.trim()
    if (!cleaned || cleaned.length < 2) return
    setRecentSearches((prev) => {
      const next = [cleaned, ...prev.filter((t) => t.toLowerCase() !== cleaned.toLowerCase())].slice(0, 5)
      try {
        localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next))
      } catch {}
      return next
    })
  }, [])

  // Build searchable UI pages & quick actions list respecting permissions
  const uiEntries = useMemo(() => {
    const items = []
    if (dashboardItem) {
      items.push({
        id: 'ui-/admin',
        type: 'ui',
        label: dashboardItem.label,
        subtitle: 'Admin Overview & KPIs',
        path: dashboardItem.path,
        icon: dashboardItem.icon,
        color: dashboardItem.color,
        bgColor: dashboardItem.bgColor,
        keywords: ROUTE_KEYWORDS['/admin'] || []
      })
    }

    navGroups.forEach((group) => {
      group.items.forEach((item) => {
        items.push({
          id: `ui-${item.path}`,
          type: 'ui',
          label: item.label,
          subtitle: group.title,
          path: item.path,
          icon: item.icon,
          color: item.color,
          bgColor: item.bgColor,
          keywords: [...(ROUTE_KEYWORDS[item.path] || []), group.title.toLowerCase()]
        })
      })
    })

    if (isSuperAdmin) {
      items.push({
        id: 'ui-/admin/settings',
        type: 'ui',
        label: 'System Settings',
        subtitle: 'Configuration & Security',
        path: '/admin/settings',
        icon: Settings,
        color: 'text-gray-600 dark:text-gray-300',
        bgColor: 'bg-gray-100 dark:bg-white/10',
        keywords: ROUTE_KEYWORDS['/admin/settings']
      })
    }

    items.push({
      id: 'ui-store',
      type: 'ui',
      label: 'Go to Storefront',
      subtitle: 'Open OZO customer site',
      path: '/',
      icon: Home,
      color: 'text-emerald-600 dark:text-emerald-400',
      bgColor: 'bg-emerald-100 dark:bg-emerald-950/30',
      keywords: ['store', 'home', 'frontend', 'website', 'customer']
    })

    items.push({
      id: 'action-theme',
      type: 'action',
      label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: 'Quick UI Action',
      icon: theme === 'dark' ? Sun : Moon,
      color: 'text-amber-600 dark:text-amber-400',
      bgColor: 'bg-amber-100 dark:bg-amber-950/30',
      keywords: ['dark', 'light', 'theme', 'mode', 'appearance'],
      onAction: () => toggleTheme?.()
    })

    return items
  }, [navGroups, dashboardItem, isSuperAdmin, theme, toggleTheme])

  // Filtered UI matches
  const uiMatches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return uiEntries.slice(0, 6)

    const tokens = q.split(/\s+/).filter(Boolean)
    return uiEntries
      .map((entry) => {
        const label = entry.label.toLowerCase()
        const subtitle = (entry.subtitle || '').toLowerCase()
        const kw = (entry.keywords || []).join(' ').toLowerCase()
        const haystack = `${label} ${subtitle} ${kw}`

        const matchesAll = tokens.every((t) => haystack.includes(t))
        if (!matchesAll) return null

        let score = 1
        if (label.startsWith(q)) score += 10
        else if (label.includes(q)) score += 6
        else if (kw.includes(q)) score += 4
        return { ...entry, score }
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
  }, [query, uiEntries])

  // Debounced multi-table DB search
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setDbResults({
        products: [],
        orders: [],
        users: [],
        doctors: [],
        appointments: [],
        categories: [],
        marts: []
      })
      setIsSearchingDb(false)
      return
    }

    const safeQ = sanitizeOrTerm(trimmed)
    if (!safeQ) {
      setIsSearchingDb(false)
      return
    }

    setIsSearchingDb(true)
    const currentReqId = ++requestIdRef.current

    const timer = setTimeout(async () => {
      try {
        const isNumeric = /^\d+$/.test(safeQ)
        const aptFilters = [
          `patient_name.ilike.%${safeQ}%`,
          `patient_phone.ilike.%${safeQ}%`,
          `appointment_number.ilike.%${safeQ}%`
        ]
        if (isNumeric && safeQ.length <= 5) {
          aptFilters.push(`token_number.eq.${parseInt(safeQ, 10)}`)
        }

        const [
          productsRes,
          ordersRes,
          usersRes,
          doctorsRes,
          appointmentsRes,
          categoriesRes,
          martsRes
        ] = await Promise.all([
          supabaseAdmin
            .from('products')
            .select('id, name, brand, barcode, price, mrp, unit, quantity_available, image_url, is_available')
            .or(`name.ilike.%${safeQ}%,brand.ilike.%${safeQ}%,barcode.ilike.%${safeQ}%,slug.ilike.%${safeQ}%`)
            .order('is_available', { ascending: false })
            .limit(6),

          supabaseAdmin
            .from('orders')
            .select('id, order_number, total, status, recipient_name, recipient_phone, delivery_city, created_at')
            .or(`order_number.ilike.%${safeQ}%,recipient_name.ilike.%${safeQ}%,recipient_phone.ilike.%${safeQ}%,delivery_city.ilike.%${safeQ}%`)
            .order('created_at', { ascending: false })
            .limit(4),

          supabaseAdmin
            .from('users')
            .select('id, full_name, phone, email, role')
            .or(`full_name.ilike.%${safeQ}%,phone.ilike.%${safeQ}%,email.ilike.%${safeQ}%`)
            .limit(4),

          supabaseAdmin
            .from('care_doctors')
            .select('id, full_name, qualification, council_registration_number, council_state, clinic_name, city, is_verified')
            .or(`full_name.ilike.%${safeQ}%,council_registration_number.ilike.%${safeQ}%,clinic_name.ilike.%${safeQ}%,city.ilike.%${safeQ}%,phone.ilike.%${safeQ}%`)
            .limit(4),

          supabaseAdmin
            .from('care_appointments')
            .select('id, appointment_number, token_number, patient_name, patient_phone, consultation_mode, appointment_date, fee_amount, status')
            .or(aptFilters.join(','))
            .order('created_at', { ascending: false })
            .limit(4),

          supabaseAdmin
            .from('categories')
            .select('id, name, slug, is_active')
            .or(`name.ilike.%${safeQ}%,slug.ilike.%${safeQ}%`)
            .limit(3),

          supabaseAdmin
            .from('marts')
            .select('id, name, slug, city_slug, is_active')
            .or(`name.ilike.%${safeQ}%,slug.ilike.%${safeQ}%,city_slug.ilike.%${safeQ}%`)
            .limit(3)
        ])

        if (currentReqId !== requestIdRef.current) return

        setDbResults({
          products: productsRes.data || [],
          orders: ordersRes.data || [],
          users: usersRes.data || [],
          doctors: doctorsRes.data || [],
          appointments: appointmentsRes.data || [],
          categories: categoriesRes.data || [],
          marts: martsRes.data || []
        })
      } catch (err) {
        if (currentReqId === requestIdRef.current) {
          console.warn('[AdminSmartSearch] DB search error:', err)
        }
      } finally {
        if (currentReqId === requestIdRef.current) {
          setIsSearchingDb(false)
        }
      }
    }, 220)

    return () => clearTimeout(timer)
  }, [query])

  // Flat list of selectable results for keyboard navigation
  const flatItems = useMemo(() => {
    const list = []
    uiMatches.forEach((u) => list.push(u))

    dbResults.products.forEach((p) => {
      list.push({
        id: `prod-${p.id}`,
        type: 'product',
        data: p,
        label: p.name,
        subtitle: `${p.brand || 'Product'}${p.unit ? ` • ${p.unit}` : ''}${p.barcode ? ` • #${p.barcode}` : ''}`,
        path: `/admin/products?q=${encodeURIComponent(p.barcode || p.name)}`
      })
    })

    dbResults.orders.forEach((o) => {
      list.push({
        id: `ord-${o.id}`,
        type: 'order',
        badge: 'Order',
        label: `#${o.order_number || o.id.slice(0, 8)} • ₹${o.total || 0}`,
        subtitle: `${o.recipient_name || 'Customer'}${o.recipient_phone ? ` (${o.recipient_phone})` : ''} • ${o.status}`,
        path: `/admin/orders?id=${encodeURIComponent(o.id)}&q=${encodeURIComponent(o.order_number || '')}`
      })
    })

    dbResults.doctors.forEach((d) => {
      list.push({
        id: `doc-${d.id}`,
        type: 'doctor',
        badge: d.is_verified ? 'Doctor' : 'Pending Dr',
        label: `${d.full_name} (${d.qualification || 'RMP'})`,
        subtitle: `Reg: ${d.council_registration_number || 'N/A'} (${d.council_state || 'Bihar'}) • ${d.city || d.clinic_name || ''}`,
        path: `/admin/care/doctors?q=${encodeURIComponent(d.council_registration_number || d.full_name)}`
      })
    })

    dbResults.appointments.forEach((a) => {
      list.push({
        id: `apt-${a.id}`,
        type: 'appointment',
        badge: `Token #${a.token_number || '1'}`,
        label: `${a.patient_name} • ${a.appointment_number || ''}`,
        subtitle: `${a.patient_phone || ''} • ${a.appointment_date || ''} • ${a.status}`,
        path: `/admin/care/appointments?id=${encodeURIComponent(a.id)}&q=${encodeURIComponent(a.appointment_number || a.patient_name)}`
      })
    })

    dbResults.users.forEach((u) => {
      list.push({
        id: `usr-${u.id}`,
        type: 'user',
        badge: u.role || 'User',
        label: u.full_name || u.phone || u.email || 'User',
        subtitle: `${u.phone || ''}${u.email ? ` • ${u.email}` : ''}`,
        path: `/admin/users?q=${encodeURIComponent(u.phone || u.email || u.full_name || '')}`
      })
    })

    dbResults.categories.forEach((c) => {
      list.push({
        id: `cat-${c.id}`,
        type: 'category',
        badge: 'Category',
        label: c.name,
        subtitle: `Slug: ${c.slug}`,
        path: `/admin/categories?q=${encodeURIComponent(c.name)}`
      })
    })

    dbResults.marts.forEach((m) => {
      list.push({
        id: `mart-${m.id}`,
        type: 'mart',
        badge: 'Mart',
        label: m.name,
        subtitle: `City: ${m.city_slug || m.slug}`,
        path: '/admin/marts'
      })
    })

    return list
  }, [uiMatches, dbResults])

  useEffect(() => {
    setActiveIndex(0)
  }, [query, flatItems.length])

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        if (window.innerWidth < 640) {
          setIsMobileModalOpen(true)
          setTimeout(() => mobileInputRef.current?.focus(), 50)
        } else {
          setIsOpen(true)
          inputRef.current?.focus()
        }
      } else if (e.key === 'Escape') {
        setIsOpen(false)
        setIsMobileModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // Close dropdown on outside click
  useEffect(() => {
    const onClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const handleSelectItem = useCallback((item) => {
    if (!item) return
    saveRecentSearch(query || item.label)
    setIsOpen(false)
    setIsMobileModalOpen(false)
    if (item.type === 'action' && item.onAction) {
      item.onAction()
      return
    }
    if (item.path) {
      navigate(item.path)
    }
  }, [navigate, query, saveRecentSearch])

  const handleInputKeyDown = (e) => {
    if (!isOpen && !isMobileModalOpen) setIsOpen(true)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((prev) => (flatItems.length > 0 ? (prev + 1) % flatItems.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((prev) => (flatItems.length > 0 ? (prev - 1 + flatItems.length) % flatItems.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (flatItems[activeIndex]) {
        handleSelectItem(flatItems[activeIndex])
      } else if (query.trim()) {
        saveRecentSearch(query)
        setIsOpen(false)
        setIsMobileModalOpen(false)
        navigate(`/admin/products?q=${encodeURIComponent(query.trim())}`)
      }
    }
  }

  const dbSectionItems = flatItems.filter(
    (item) => !['ui', 'action', 'product'].includes(item.type)
  )
  const productItems = flatItems.filter((item) => item.type === 'product')

  const getIndexOf = (id) => flatItems.findIndex((i) => i.id === id)

  const renderBadgeIcon = (type) => {
    switch (type) {
      case 'order':
        return <ShoppingBag className="w-4 h-4 text-orange-500" />
      case 'doctor':
        return <Stethoscope className="w-4 h-4 text-emerald-500" />
      case 'appointment':
        return <Calendar className="w-4 h-4 text-sky-500" />
      case 'user':
        return <Users className="w-4 h-4 text-indigo-500" />
      case 'category':
        return <Tag className="w-4 h-4 text-green-500" />
      case 'mart':
        return <Store className="w-4 h-4 text-rose-500" />
      default:
        return <Database className="w-4 h-4 text-gray-400" />
    }
  }

  const renderDropdownContent = () => {
    const trimmed = query.trim()
    const hasAnyResult = flatItems.length > 0

    return (
      <div className="max-h-[70vh] overflow-y-auto divide-y divide-gray-100 dark:divide-white/5">
        {/* Recent searches when empty */}
        {!trimmed && recentSearches.length > 0 && (
          <div className="p-3 space-y-2">
            <div className="flex items-center justify-between px-1">
              <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> Recent Searches
              </span>
              <button
                type="button"
                onClick={() => {
                  setRecentSearches([])
                  try { localStorage.removeItem(RECENT_SEARCHES_KEY) } catch {}
                }}
                className="text-[11px] font-bold text-gray-400 hover:text-rose-500 cursor-pointer"
              >
                Clear
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 px-1">
              {recentSearches.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => setQuery(term)}
                  className="px-2.5 py-1 rounded-lg bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* 1. UI Pages & Quick Actions */}
        {uiMatches.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
              <span>UI Pages &amp; Quick Actions</span>
            </p>
            {uiMatches.map((item) => {
              const idx = getIndexOf(item.id)
              const isHighlighted = idx === activeIndex
              const IconComp = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-white'
                      : 'hover:bg-gray-50 dark:hover:bg-white/5 text-gray-800 dark:text-gray-200'
                  }`}
                >
                  <div className={`p-2 rounded-xl shrink-0 ${item.bgColor || 'bg-gray-100 dark:bg-white/10'}`}>
                    <IconComp className={`w-4 h-4 ${item.color || 'text-gray-500'}`} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{item.label}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.subtitle}</p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-gray-400 shrink-0" />
                </button>
              )
            })}
          </div>
        )}

        {/* 2. Products Catalog DB */}
        {(productItems.length > 0 || (trimmed.length >= 2 && isSearchingDb)) && (
          <div className="p-2.5 space-y-1">
            <div className="flex items-center justify-between px-2.5 py-1">
              <p className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5 text-blue-500" />
                <span>Products ({productItems.length})</span>
              </p>
              {trimmed.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    saveRecentSearch(trimmed)
                    setIsOpen(false)
                    setIsMobileModalOpen(false)
                    navigate(`/admin/products?q=${encodeURIComponent(trimmed)}`)
                  }}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  View all in Products →
                </button>
              )}
            </div>

            {productItems.map((item) => {
              const p = item.data
              const idx = getIndexOf(item.id)
              const isHighlighted = idx === activeIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-950 dark:text-white'
                      : 'hover:bg-gray-50 dark:hover:bg-white/5 text-gray-800 dark:text-gray-200'
                  }`}
                >
                  {p.image_url ? (
                    <img
                      src={p.image_url}
                      alt={p.name}
                      className="w-9 h-9 rounded-lg object-cover border border-gray-200 dark:border-white/10 shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-500 flex items-center justify-center shrink-0">
                      <Package className="w-4 h-4" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{item.label}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.subtitle}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-black font-mono text-gray-900 dark:text-white">
                      ₹{p.price ?? p.mrp ?? 0}
                    </p>
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                      (p.quantity_available ?? 0) > 0 && p.is_available !== false
                        ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                        : 'bg-rose-500/10 text-rose-500'
                    }`}>
                      {(p.quantity_available ?? 0) > 0 ? `Qty ${p.quantity_available}` : 'Out of Stock'}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* 3. Multi-Table Database Records */}
        {dbSectionItems.length > 0 && (
          <div className="p-2.5 space-y-1">
            <p className="px-2.5 py-1 text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-purple-500" />
              <span>Database Records ({dbSectionItems.length})</span>
            </p>
            {dbSectionItems.map((item) => {
              const idx = getIndexOf(item.id)
              const isHighlighted = idx === activeIndex
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => handleSelectItem(item)}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    isHighlighted
                      ? 'bg-purple-50 dark:bg-purple-500/15 text-purple-950 dark:text-white'
                      : 'hover:bg-gray-50 dark:hover:bg-white/5 text-gray-800 dark:text-gray-200'
                  }`}
                >
                  <div className="w-9 h-9 rounded-xl bg-gray-100 dark:bg-white/5 flex items-center justify-center shrink-0">
                    {renderBadgeIcon(item.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold truncate">{item.label}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{item.subtitle}</p>
                  </div>
                  {item.badge && (
                    <span className="text-[11px] font-black uppercase px-2 py-0.5 rounded-full bg-gray-100 dark:bg-white/10 text-gray-600 dark:text-gray-300 shrink-0">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Loading / Empty State */}
        {trimmed.length >= 2 && isSearchingDb && (
          <div className="px-4 py-3 flex items-center gap-2 text-xs font-semibold text-gray-500 dark:text-gray-400">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
            <span>Searching products, orders, users &amp; OzoSarthi database...</span>
          </div>
        )}

        {trimmed.length >= 2 && !isSearchingDb && !hasAnyResult && (
          <div className="p-8 text-center space-y-2">
            <Search className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto" />
            <p className="text-sm font-bold text-gray-700 dark:text-gray-300">
              No UI or database matches for &quot;{trimmed}&quot;
            </p>
            <p className="text-xs text-gray-400">
              Try a product name, barcode, order number, phone number, doctor name, or page like &quot;care&quot; / &quot;sql&quot;.
            </p>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Desktop Omnisearch */}
      <div ref={containerRef} className="relative hidden sm:block">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ozo-gray dark:text-gray-400 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setIsOpen(true)
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Search UI, products, orders, doctors, users..."
          className="pl-10 pr-20 py-2 border border-gray-200 dark:border-white/10 bg-gray-50 dark:bg-white/5 text-sm text-gray-900 dark:text-white rounded-xl w-72 md:w-96 lg:w-[420px] focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all"
        />

        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
          {isSearchingDb && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-500" />}
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('')
                inputRef.current?.focus()
              }}
              className="p-1 rounded-md text-gray-400 hover:text-gray-700 dark:hover:text-white cursor-pointer"
              title="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden md:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-bold text-gray-400 bg-white dark:bg-white/10 border border-gray-200 dark:border-white/10 rounded">
              Ctrl K
            </kbd>
          )}
        </div>

        {/* Dropdown Results Panel */}
        {isOpen && (
          <div className="absolute left-0 mt-2 w-[480px] max-w-[90vw] bg-white dark:bg-[#14161b] border border-gray-200 dark:border-white/10 rounded-2xl shadow-2xl z-50 overflow-hidden">
            {renderDropdownContent()}
            <div className="px-3.5 py-2 bg-gray-50 dark:bg-white/[0.02] border-t border-gray-100 dark:border-white/5 flex items-center justify-between text-[11px] text-gray-400">
              <span>↑↓ Navigate • Enter Open • Esc Close</span>
              <span className="font-mono">UI + Catalog + Live DB</span>
            </div>
          </div>
        )}
      </div>

      {/* Mobile Search Trigger */}
      <button
        type="button"
        onClick={() => {
          setIsMobileModalOpen(true)
          setTimeout(() => mobileInputRef.current?.focus(), 50)
        }}
        className="sm:hidden p-2 rounded-xl hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-gray-300 cursor-pointer"
        aria-label="Global Search"
      >
        <Search className="w-5 h-5" />
      </button>

      {/* Mobile Fullscreen Smart Search Modal */}
      {isMobileModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm p-3 flex flex-col sm:hidden"
          onClick={() => setIsMobileModalOpen(false)}
        >
          <div
            className="w-full bg-white dark:bg-[#14161b] rounded-2xl border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 border-b border-gray-100 dark:border-white/10 flex items-center gap-2">
              <Search className="w-4 h-4 text-gray-400 shrink-0" />
              <input
                ref={mobileInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search UI, products, orders, doctors..."
                className="flex-1 bg-transparent text-sm text-gray-900 dark:text-white focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsMobileModalOpen(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderDropdownContent()}
          </div>
        </div>
      )}
    </>
  )
}
