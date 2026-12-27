import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Header from '../components/Header'
import CareHeader from '../components/care/CareHeader'
import Footer from '../components/Footer'
import CareFooter from '../components/care/CareFooter'
import BottomNav from '../components/BottomNav'
import BottomNavCare from '../components/care/BottomNavCare'
import NetworkStatusBanner from '../components/NetworkStatusBanner'
import { useAuthStore } from '../stores/authStore'
import { useCartStore } from '../stores/cartStore'
import { useWishlistStore } from '../stores/wishlistStore'
import { useProductStore } from '../stores/productStore'
import { useLocationStore } from '../stores/locationStore'
import { useServiceModeStore } from '../stores/serviceModeStore'
import { isSarthiHost, isMartHost, isLocalHost, MART_ORIGIN, SARTHI_ORIGIN } from '../config/brandConfig'
import { navigateCrossDomainWithSession } from '../utils/crossDomainAuth'
import { CARE_MEDICINES_ENABLED } from '../config/careConfig'

const MainLayout = () => {
  const { user } = useAuthStore()
  const { fetchWishlist } = useWishlistStore()
  const { fetchCategories, fetchOffers } = useProductStore()
  const { selectedCitySlug, isLocationInitialized, coordinates, detectLocation, fetchActiveCities } = useLocationStore()
  const location = useLocation()
  const navigate = useNavigate()

  const [isMobile, setIsMobile] = useState(window.innerWidth < 768)

  const isSelectLocation = location.pathname === '/select-location'
  const isAuthPage = location.pathname.startsWith('/auth')
  const isAdminPage = location.pathname.startsWith('/admin')

  useEffect(() => {
    // Fetch active cities on layout load — retry once after 3s on failure
    fetchActiveCities().catch(() => {
      setTimeout(() => {
        fetchActiveCities().catch(console.error)
      }, 3000)
    })
  }, [fetchActiveCities])

  // Enforce strict domain separation on production:
  // - Mart stays on ozomart.store
  // - Care (OzoSarthi) & Services stay on ozosarthi.online
  useEffect(() => {
    if (isLocalHost()) return
    const path = location.pathname
    if (isMartHost()) {
      if (path === '/care' || path.startsWith('/care/') || path === '/doctors' || path.startsWith('/doctors/')) {
        navigateCrossDomainWithSession(`${SARTHI_ORIGIN}${path === '/care' || path === '/doctors' ? '/' : path}${location.search}`, { replace: true })
      } else if (path === '/services' || path.startsWith('/services/')) {
        navigateCrossDomainWithSession(`${SARTHI_ORIGIN}${path}${location.search}`, { replace: true })
      }
    } else if (isSarthiHost()) {
      if (
        path === '/products' ||
        path.startsWith('/product/') ||
        path.startsWith('/category/') ||
        path === '/categories' ||
        path === '/offers' ||
        path === '/cart' ||
        path === '/checkout'
      ) {
        navigateCrossDomainWithSession(`${MART_ORIGIN}${path}${location.search}`, { replace: true })
      }
    }
  }, [location.pathname, location.search])

  // Geo-Guard: Redirect to select location if no address has been set at all (skip for OzoSarthi OPD browsing when medicines delivery is off)
  useEffect(() => {
    const address = useLocationStore.getState().address
    const isSarthi = isSarthiHost()
    const isCareOrSarthiRoute =
      isSarthi ||
      location.pathname.startsWith('/care') ||
      location.pathname.startsWith('/doctors') ||
      location.pathname.startsWith('/appointments') ||
      location.pathname.startsWith('/book')

    if (
      isLocationInitialized &&
      !address &&
      !isSelectLocation &&
      !isAuthPage &&
      !isAdminPage &&
      !(isCareOrSarthiRoute && !CARE_MEDICINES_ENABLED)
    ) {
      navigate('/select-location', { replace: true, state: { from: location.pathname + location.search } })
    }
  }, [isLocationInitialized, isSelectLocation, isAuthPage, isAdminPage, navigate, location])

  useEffect(() => {
    let checkInterval
    
    const triggerDetectLocation = () => {
      if (location.pathname.startsWith('/admin') || coordinates) {
        clearInterval(checkInterval)
        return
      }

      // Wait for notification permission flow to be resolved/dismissed first
      const isNotificationFlowDone = !user || 
        (typeof window !== 'undefined' && 'Notification' in window && Notification.permission !== 'default') || 
        sessionStorage.getItem('ozo_notification_prompt_dismissed') === 'true'

      if (isNotificationFlowDone) {
        detectLocation(false, true)
        clearInterval(checkInterval)
      }
    }

    triggerDetectLocation()

    if (!coordinates && !location.pathname.startsWith('/admin')) {
      checkInterval = setInterval(triggerDetectLocation, 1500)
    }

    return () => clearInterval(checkInterval)
  }, [location.pathname, coordinates, detectLocation, user])

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768)
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [])

  const isCategoryPage = location.pathname.startsWith('/category/')
  const isProductsPage = location.pathname === '/products'
  const isSearchPage = location.pathname === '/search'
  
  const isSarthi = isSarthiHost()
  const currentMode = useServiceModeStore(state => state.currentMode)

  const isServicesPath = location.pathname.startsWith('/services')
  const isCarePath =
    (isSarthi && location.pathname === '/') ||
    location.pathname.startsWith('/care') ||
    location.pathname.startsWith('/doctors') ||
    location.pathname.startsWith('/book') ||
    location.pathname.startsWith('/appointments') ||
    location.pathname.startsWith('/doctor') ||
    location.pathname.startsWith('/pharmacy') ||
    location.pathname.startsWith('/patient')

  const isMartExplicitPath =
    (!isSarthi && location.pathname === '/') ||
    location.pathname.startsWith('/product') ||
    location.pathname.startsWith('/category') ||
    location.pathname.startsWith('/cart') ||
    location.pathname.startsWith('/checkout') ||
    isServicesPath

  const isCareMode = !isServicesPath && (isCarePath || (isSarthi && !isMartExplicitPath) || (currentMode === 'care' && !isMartExplicitPath))
  
  const hideHeader = isSelectLocation || isAuthPage || isCategoryPage || (isSearchPage && isMobile)
  const hideHeaderFooter = isSelectLocation || isAuthPage
  const hideFooter = isSelectLocation || isAuthPage || isProductsPage || isCategoryPage

  useEffect(() => {
    if (hideHeader) {
      document.documentElement.style.setProperty('--header-height', '0px')
    }
  }, [hideHeader])

  useEffect(() => {
    // Fetch initial data
    fetchCategories()
    fetchOffers()
  }, [fetchCategories, fetchOffers])

  useEffect(() => {
    // Fetch user-specific data when logged in
    if (user) {
      fetchWishlist()
    }
  }, [user, fetchWishlist])

  return (
    <div className="min-h-screen bg-ozo-gray-bg dark:bg-[#0a0a0a] flex flex-col transition-colors duration-300 w-full max-w-full overflow-x-clip">
      {/* Real-time Network status pill on slow connections or offline */}
      <NetworkStatusBanner />

      {/* Header - Hidden on select location, auth, and category to avoid double headers or distraction */}
      {!hideHeader && (isCareMode ? <CareHeader /> : <Header />)}

      {/* Main Content */}
      <main className={`flex-1 ${hideHeaderFooter || isCategoryPage ? '' : 'pb-28 md:pb-8'} w-full max-w-full overflow-x-clip relative`}>
        <Outlet />
      </main>
      
      {/* Footer (Desktop/Tablet) */}
      {!hideFooter && (isCareMode ? <CareFooter /> : <Footer />)}

      {/* Bottom Navigation (Mobile Only) */}
      {!hideHeaderFooter && (isCareMode ? <BottomNavCare /> : <BottomNav />)}
    </div>
  )
}

export default MainLayout