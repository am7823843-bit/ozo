import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { supabase, authHelpers, supabaseAdmin, isJwtExpired } from '../lib/supabase'
import toast from 'react-hot-toast'
import { useLocationStore } from './locationStore'
import { oneSignalLogin, oneSignalLogout } from '../utils/onesignal'
import { isSarthiHost } from '../config/brandConfig'
import {
  consumeUrlSsoHash,
  pullSharedSsoSession,
  pushSharedSsoSession,
  clearSharedSsoSession,
} from '../utils/crossDomainAuth'

// Module-level subscription handle — kept outside the store so it survives
// store re-creation and can be cleaned up before re-registering.
let authSubscription = null

// Module-level flag to prevent concurrent SIGNED_IN profile fetches from
// racing against each other (e.g. rapid token refreshes triggering the event
// multiple times before the first fetch resolves).
let profileFetchInProgress = false
let activeProfilePollInterval = null

// Helper to ensure user profile exists in public.users table (important for OAuth logins)
const ensureProfileExists = async (user, accessToken = null) => {
  if (!user?.id) return null

  if (!accessToken && typeof window !== 'undefined' && window.__ozo_access_token) {
    accessToken = window.__ozo_access_token
  }
  if (accessToken && typeof window !== 'undefined') {
    window.__ozo_access_token = accessToken
  }

  try {
    // 1. Fetch via RPC / authHelpers
    try {
      const { data: profile } = await authHelpers.getUserProfile(user.id, accessToken)
      if (profile && profile.id) return { ...profile, isFallback: false }
    } catch (_) {}

    // 2. Direct table fetch with authenticated supabase client (passes Bearer token to satisfy auth.uid() RLS policy)
    try {
      const { data: directProfile } = await supabase
        .from('users')
        .select('*')
        .eq('id', user.id)
        .maybeSingle()
      if (directProfile) return { ...directProfile, isFallback: false }
    } catch (_) {}

    // 3. Truly missing in DB — insert new row
    const metadata = user.user_metadata || {}
    const fullName = metadata.full_name || metadata.name || user.email?.split('@')[0] || 'Ozo User'
    const avatarUrl = metadata.avatar_url || metadata.picture || ''
    const phone = metadata.phone || user.phone || ''

    const profileData = {
      id: user.id,
      email: user.email,
      full_name: fullName,
      avatar_url: avatarUrl,
      phone: phone || null,
      role: 'customer',
    }

    try {
      const { data: newProfile, error: insertError } = await supabase
        .from('users')
        .insert([profileData])
        .select()
        .maybeSingle()

      if (newProfile) return { ...newProfile, isFallback: false }

      // If insert collision (row already exists) or error, re-select via authenticated client
      if (insertError) {
        const { data: existingProfile } = await supabase
          .from('users')
          .select('*')
          .eq('id', user.id)
          .maybeSingle()

        if (existingProfile) return { ...existingProfile, isFallback: false }
      }
    } catch (_) {}

    return null
  } catch (err) {
    console.error('[OZO Auth] Error in ensureProfileExists:', err)
    return null
  }
}

// Helper to enrich profile roles and check if admin
const enrichProfileRoles = (profile) => {
  if (!profile) return null

  // Fallback profiles are display-only placeholders. They MUST NOT grant elevated roles!
  if (profile.isFallback) {
    return {
      ...profile,
      role: 'customer',
      roles: [],
      isSuperAdmin: false,
      isCityManager: false,
      isServiceManager: false,
      isMartOwner: false,
      isRider: false,
      isCustomer: true,
      isFallback: true,
    }
  }

  const rawRoles = profile.user_roles || profile.roles
  const rolesList = Array.isArray(rawRoles)
    ? rawRoles
    : (rawRoles && typeof rawRoles === 'object' ? [rawRoles] : [])

  const hasSuperAdmin = rolesList.some(r => r?.role === 'super_admin') || profile.role === 'admin' || profile.role === 'super_admin'
  const hasCityManager = rolesList.some(r => r?.role === 'city_manager') || profile.role === 'city_manager'
  const hasServiceManager = rolesList.some(r => r?.role === 'service_manager') || profile.role === 'service_manager'
  const hasMartOwner = rolesList.some(r => r?.role === 'mart_owner') || profile.role === 'mart_owner' || profile.role === 'mart_operator'
  const hasRider = rolesList.some(r => r?.role === 'rider') || profile.role === 'rider' || profile.role === 'captain'
  const hasCustomer = rolesList.some(r => r?.role === 'customer') || profile.role === 'customer'

  // Set top-level role for backward compatibility
  let primaryRole = profile.role || 'customer'
  if (hasSuperAdmin) primaryRole = 'super_admin'
  else if (hasCityManager) primaryRole = 'city_manager'
  else if (hasServiceManager) primaryRole = 'service_manager'
  else if (hasMartOwner) primaryRole = 'mart_owner'
  else if (hasRider) primaryRole = 'rider'
  else if (hasCustomer && !['service_manager', 'mart_operator', 'mart_owner', 'captain', 'rider', 'city_manager', 'super_admin', 'admin'].includes(profile.role)) primaryRole = 'customer'

  return {
    ...profile,
    role: primaryRole,
    roles: rolesList,
    isSuperAdmin: !!hasSuperAdmin,
    isCityManager: !!hasCityManager,
    isServiceManager: !!hasServiceManager,
    isMartOwner: !!hasMartOwner,
    isRider: !!hasRider,
    isCustomer: !!hasCustomer,
    isFallback: false,
  }
}

const checkAdmin = (profile) => {
  if (!profile) return false
  try {
    const enriched = enrichProfileRoles(profile)
    return !!(enriched?.isSuperAdmin || enriched?.isCityManager || profile.role === 'admin' || profile.role === 'super_admin')
  } catch (e) {
    return profile.role === 'admin' || profile.role === 'super_admin'
  }
}

export const useAuthStore = create(
  persist(
    (set, get) => ({
      // State
      user: null,
      profile: null,
      isLoading: false,
      isInitialized: (() => {
        if (typeof window === 'undefined') return false
        try {
          const rawStore = localStorage.getItem('ozo-auth-storage')
          if (rawStore) {
            const parsedStore = JSON.parse(rawStore)
            const state = parsedStore?.state
            if (state?.user && state?.isAuthenticated) {
              const rawAuth = localStorage.getItem('ozo-auth-token')
              if (rawAuth) {
                const parsedAuth = JSON.parse(rawAuth)
                const token = parsedAuth?.access_token || parsedAuth?.currentSession?.access_token || parsedAuth?.session?.access_token
                if (token && !isJwtExpired(token)) {
                  return true
                }
              }
            }
          }
        } catch (_) {}
        return false
      })(),
      isAuthenticated: false,
      isAdmin: false,

      // Helpers
      enrichProfileRoles: (p) => enrichProfileRoles(p),
      checkAdmin: (p) => checkAdmin(p),

      // Initialize auth
      initializeAuth: async () => {
        try {
          set({ isLoading: true })

          // Tear down any existing listener before registering a new one.
          // Without this, calling initializeAuth more than once (e.g. React
          // StrictMode double-invoke, HMR) accumulates duplicate listeners
          // that each fire on every auth event.
          if (authSubscription) {
            authSubscription.unsubscribe()
            authSubscription = null
          }

          // ─── IMPORTANT: Register the auth state change listener BEFORE
          // calling getSession(). On the OAuth callback page, the Supabase SDK
          // exchanges the PKCE code and fires SIGNED_IN during or right after
          // getSession(). If we register the listener after getSession() returns
          // we miss that event and the store stays unauthenticated, causing
          // AuthCallback to fall back to /auth.
          //
          // We attach the listener now (using a temporary ref) and move the
          // full handler definition below so it has access to the session
          // variable from getSession(). The handler ignores events that arrive
          // before the initial session fetch completes via the earlyEvents queue.
          let initComplete = false
          let earlySignedInCapture = null // { event, session } captured before init completes

          const { data: { subscription: earlySubscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
              // Capture a SIGNED_IN that fires before initializeAuth finishes
              if (!initComplete && event === 'SIGNED_IN' && session?.user) {
                earlySignedInCapture = { event, session }
              }
            }
          )

          // 1. Check for encrypted cross-domain SSO handoff in URL hash (#ozo_sso=...)
          let session = null
          try {
            const hashTokens = await consumeUrlSsoHash()
            if (hashTokens?.access_token && hashTokens?.refresh_token) {
              const { data: ssoData } = await supabase.auth.setSession({
                access_token: hashTokens.access_token,
                refresh_token: hashTokens.refresh_token,
              })
              if (ssoData?.session) {
                session = ssoData.session
              }
            }
          } catch (ssoErr) {
            console.warn('[OZO Auth] Cross-domain hash handoff warning:', ssoErr)
          }

          // 2. Get current local session — use a generous timeout so slow tab-reloads
          // still get their token before isInitialized flips to true.
          if (!session) {
            try {
              const res = await Promise.race([
                supabase.auth.getSession(),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Session fetch timeout')), 4000))
              ])
              session = res?.data?.session || null
            } catch (sessErr) {
              console.warn('[OZO Auth] Session pre-fetch timeout/error:', sessErr)
            }
          }

          // 3. If still unauthenticated locally, try shared cross-domain SSO cookie (/__sso)
          if (!session && typeof window !== 'undefined' && !window.location.pathname.startsWith('/auth/callback')) {
            try {
              const sharedTokens = await pullSharedSsoSession()
              if (sharedTokens?.access_token && sharedTokens?.refresh_token) {
                const { data: restored } = await supabase.auth.setSession({
                  access_token: sharedTokens.access_token,
                  refresh_token: sharedTokens.refresh_token,
                })
                if (restored?.session) {
                  session = restored.session
                }
              }
            } catch (pullErr) {
              console.warn('[OZO Auth] Shared SSO restore warning:', pullErr)
            }
          }

          // If session token is expired, try a refresh before giving up
          if (session && session.access_token) {
            const exp = session.expires_at ? (session.expires_at * 1000) : 0
            if (exp > 0 && exp < Date.now() + 5000) {
              try {
                const { data: refreshed } = await supabase.auth.refreshSession()
                if (refreshed?.session) session = refreshed.session
              } catch (_) {}
            }
          }

          if (session?.user) {
            // Warm the in-memory token cache for customFetch fast-path
            if (typeof window !== 'undefined' && session.access_token) {
              window.__ozo_access_token = session.access_token
            }

            // Keep shared cross-domain SSO cookie up to date
            pushSharedSsoSession(session)

            // Sync user to OneSignal push notification service
            oneSignalLogin(session.user.id)

            // Build initial profile from cache/local metadata to initialize instantly
            const localProfile = get().profile
            const baseProfile = (localProfile && localProfile.id === session.user.id)
              ? { ...localProfile, isFallback: false }
              : {
                  id: session.user.id,
                  email: session.user.email,
                  full_name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'Ozo User',
                  phone: session.user.user_metadata?.phone || session.user.phone || '',
                  role: 'customer',
                  user_roles: [],
                  isFallback: false,
                }

            const initialProfile = enrichProfileRoles(baseProfile)

            // Instantly mark as initialized using cached credentials/profile
            set({
              user: session.user,
              profile: initialProfile,
              isAuthenticated: true,
              isAdmin: checkAdmin(initialProfile),
              isLoading: false,
              isInitialized: true,
            })

            // Fetch fresh profile in the background (SWR pattern) and update state silently
            ensureProfileExists(session.user, session.access_token)
              .then((dbProfile) => {
                if (dbProfile) {
                  const updatedProfile = enrichProfileRoles(dbProfile)
                  set({
                    profile: updatedProfile,
                    isAdmin: checkAdmin(updatedProfile),
                  })
                }
              })
              .catch((err) => {
                console.warn('[OZO Auth] Background profile sync failed:', err)
              })
          } else {
            set({
              user: null,
              profile: null,
              isAuthenticated: false,
              isAdmin: false,
              isLoading: false,
              isInitialized: true,
            })
          }

          // Mark init as complete and tear down the early capture listener.
          initComplete = true
          earlySubscription.unsubscribe()

          // Register the permanent auth state change listener and store the
          // subscription handle so it can be torn down if initializeAuth is called again.
          const { data: { subscription } } = supabase.auth.onAuthStateChange(
            (event, session) => {
              // Sync session to supabaseAdmin and window memory cache
              if (session) {
                // Warm the in-memory token cache for customFetch fast-path
                if (typeof window !== 'undefined' && session.access_token) {
                  window.__ozo_access_token = session.access_token
                }
              } else {
                if (typeof window !== 'undefined') {
                  window.__ozo_access_token = null
                }
              }

              if (event === 'SIGNED_IN' && session?.user) {
                // Keep shared cross-domain SSO cookie synced with latest session
                pushSharedSsoSession(session)

                // Sync user to OneSignal push notification service
                oneSignalLogin(session.user.id)

                // ★ Set user + isAuthenticated IMMEDIATELY so route guards
                // (ProtectedRoute, CompleteProfileRoute, PublicOnlyRoute) see
                // the authenticated user right away.  Previously this was
                // deferred until after ensureProfileExists() resolved, which
                // left a multi-second window where user was null and the
                // guards bounced users back to /auth.
                const localProfile = get().profile
                const enrichedLocal = enrichProfileRoles(localProfile)
                set({
                  user: session.user,
                  isAuthenticated: true,
                  // Keep the cached profile (if any) so the UI isn't blank
                  ...(localProfile && localProfile.id === session.user.id
                    ? { profile: enrichedLocal, isAdmin: checkAdmin(enrichedLocal) }
                    : {}),
                })

                // Guard against concurrent profile fetches caused by rapid
                // SIGNED_IN events (e.g. token refresh firing while the
                // previous fetch is still in-flight).
                if (profileFetchInProgress) return
                profileFetchInProgress = true

                // Fetch fresh profile in the background
                setTimeout(async () => {
                  try {
                    let profile = null
                    try {
                      profile = await ensureProfileExists(session.user, session.access_token)
                    } catch (err) {
                      console.warn('Failed to ensure profile on sign in:', err)
                    }

                    // Merge: start with local profile, overwrite with fresh DB profile
                    // details only if the user ID matches.
                    // DB role always wins to prevent stale-cache role mismatch issues.
                    const currentLocalProfile = get().profile
                    const rawProfile = profile
                      ? (currentLocalProfile && currentLocalProfile.id === profile.id
                          ? {
                              ...currentLocalProfile,
                              ...profile,
                              role: profile.role, // DB role always wins
                              avatar_url: profile.avatar_url || currentLocalProfile.avatar_url || '',
                              isFallback: false,
                            }
                          : { ...profile, isFallback: false })
                      : currentLocalProfile
                    const finalProfile = enrichProfileRoles(rawProfile)

                    set({
                      profile: finalProfile,
                      isAdmin: checkAdmin(finalProfile),
                    })

                    // Sync guest addresses immediately upon SIGNED_IN
                    try {
                      await useLocationStore.getState().fetchUserAddresses()
                    } catch (addrErr) {
                      console.error('Failed to sync guest addresses on sign in:', addrErr)
                    }
                  } finally {
                    profileFetchInProgress = false
                  }
                }, 0)
              } else if (event === 'SIGNED_OUT') {
                // Reset the in-progress guard so the next sign-in works correctly
                profileFetchInProgress = false

                // Explicit cleanup of background intervals on signout to prevent zombie loops
                if (typeof window !== 'undefined') {
                  if (window._ozoReconnectInterval) {
                    clearInterval(window._ozoReconnectInterval)
                    window._ozoReconnectInterval = null
                  }
                }
                if (activeProfilePollInterval) {
                  clearInterval(activeProfilePollInterval)
                  activeProfilePollInterval = null
                }

                // Clear user mapping in OneSignal
                oneSignalLogout()

                set({
                  user: null,
                  profile: null,
                  isAuthenticated: false,
                  isAdmin: false,
                })
                try {
                  useLocationStore.getState().clearLocation()
                } catch (err) {
                  console.warn('Failed to clear location on SIGNED_OUT:', err)
                }
                localStorage.removeItem('ozo-auth-token')
                localStorage.removeItem('ozo_refresh_lock_ts')
              } else if (event === 'TOKEN_REFRESHED' && session?.user) {
                // Warm the in-memory token cache for customFetch fast-path
                if (typeof window !== 'undefined' && session.access_token) {
                  window.__ozo_access_token = session.access_token
                }

                // Keep shared cross-domain SSO cookie updated with rotated refresh token
                pushSharedSsoSession(session)

                set({
                  user: session.user,
                  isAuthenticated: true,
                })

                // Refresh profile in background so role changes are picked up
                // without requiring a hard page reload.
                setTimeout(async () => {
                  try {
                    const userId = session.user.id
                    const { data } = await authHelpers.getUserProfile(userId)
                    if (data) {
                      const currentProfile = get().profile
                      const merged = enrichProfileRoles(
                        currentProfile && currentProfile.id === userId
                          ? { ...currentProfile, ...data, role: data.role, avatar_url: data.avatar_url || currentProfile.avatar_url || '', isFallback: false }
                          : { ...data, isFallback: false }
                      )
                      set({ profile: merged, isAdmin: checkAdmin(merged) })
                    }
                  } catch (err) {
                    console.warn('[authStore] Background profile refresh on TOKEN_REFRESHED failed:', err)
                  }
                }, 0)
              }
            }
          )

          authSubscription = subscription

          // If a SIGNED_IN event was captured before the permanent listener was
          // registered (race condition on OAuth callback page), replay it now so
          // the store doesn't stay unauthenticated after the PKCE code exchange.
          if (earlySignedInCapture) {
            const { session: earlySess } = earlySignedInCapture
            // Only replay if the store didn't already pick up this session
            if (earlySess?.user && !get().isAuthenticated) {
              // Use get().profile instead of the block-scoped localProfile
              // variable which is not accessible here.
              const cachedProfile = get().profile
              const enrichedCached = enrichProfileRoles(cachedProfile)
              set({
                user: earlySess.user,
                isAuthenticated: true,
                ...(cachedProfile && cachedProfile.id === earlySess.user.id
                  ? { profile: enrichedCached, isAdmin: checkAdmin(enrichedCached) }
                  : {}),
              })
              oneSignalLogin(earlySess.user.id)
              // Kick off profile fetch in background
              setTimeout(async () => {
                try {
                  const profile = await ensureProfileExists(earlySess.user, earlySess.access_token)
                  const currentLocalProfile = get().profile
                  const finalProfile = enrichProfileRoles(profile
                    ? (currentLocalProfile && currentLocalProfile.id === profile.id
                        ? { ...currentLocalProfile, ...profile, role: profile.role, avatar_url: profile.avatar_url || currentLocalProfile.avatar_url || '', isFallback: false }
                        : { ...profile, isFallback: false })
                    : currentLocalProfile)
                  set({ profile: finalProfile, isAdmin: checkAdmin(finalProfile) })
                } catch (err) {
                  console.warn('[authStore] Early SIGNED_IN profile fetch failed:', err)
                } finally {
                  profileFetchInProgress = false
                }
              }, 0)
            }
            earlySignedInCapture = null
          }

          // BUG-19 FIX: Removed duplicate visibilitychange listener from here.
          // The module-level listener at the bottom of this file (with 2-min throttle)
          // is the correct one and already handles tab-focus session revalidation.
          // Keeping two listeners caused double session checks on every tab refocus.
        } catch (error) {
          console.error('Auth initialization error:', error)
          // Fallback: use whatever we have in the persisted store to keep the app functional
          try {
            const cachedUser = get().user
            const cachedProfile = get().profile
            const enrichedCached = cachedProfile ? enrichProfileRoles(cachedProfile) : null
            set({
              user: cachedUser || null,
              profile: enrichedCached || null,
              isAuthenticated: !!cachedUser,
              isAdmin: checkAdmin(enrichedCached),
              isLoading: false,
              isInitialized: true
            })
          } catch (_) {
            set({
              user: null,
              profile: null,
              isAuthenticated: false,
              isAdmin: false,
              isLoading: false,
              isInitialized: true
            })
          }
        }
      },

      // Sign up
      signUp: async (email, password, fullName) => {
        try {
          set({ isLoading: true })
          const { data, error } = await authHelpers.signUp(email, password, fullName)

          if (error) throw error

          toast.success('Account created successfully! Please check your email.')

          set({ isLoading: false })
          return { success: true, data }
        } catch (error) {
          console.error('Sign up error:', error)
          toast.error(error.message || 'Failed to create account')
          set({ isLoading: false })
          return { success: false, error }
        }
      },

      // Sign in
      signIn: async (email, password) => {
        try {
          set({ isLoading: true })
          const { data, error } = await authHelpers.signIn(email, password)

          if (error) throw error

          // BUG-13 FIX: Fetch profile with fallback to ensureProfileExists.
          // If getUserProfile() returns null (network blip, RLS miss), we don't
          // leave profile = null which would break all role checks post-login.
          let profile = null
          try {
            const { data: profileData } = await authHelpers.getUserProfile(data.user.id)
            profile = profileData
          } catch (_) {}

          // Fallback: ensure profile row exists in DB (handles first-time email signups)
          if (!profile) {
            try {
              profile = await ensureProfileExists(data.user, data.session?.access_token)
            } catch (_) {}
          }

          const enrichedProfile = enrichProfileRoles(profile)

          set({
            user: data.user,
            profile: enrichedProfile,
            isAuthenticated: true,
            isAdmin: checkAdmin(enrichedProfile),
            isLoading: false,
          })

          toast.success(`Welcome back, ${profile?.full_name || 'User'}!`)
          return { success: true, data }
        } catch (error) {
          console.error('Sign in error:', error)
          toast.error(error.message || 'Failed to sign in')
          set({ isLoading: false })
          return { success: false, error }
        }
      },

      // Sign in with Google (supports popup window / new tab with account selection)
      signInWithGoogle: async ({ usePopup = true } = {}) => {
        let popup = null
        try {
          set({ isLoading: true })
          
          const isMobile = typeof window !== 'undefined' && window.innerWidth < 640
          const shouldPopup = usePopup && !isMobile && typeof window !== 'undefined'

          // Open popup synchronously on the click gesture to avoid browser popup blockers
          if (shouldPopup) {
            const width = 500
            const height = 650
            const left = Math.round(window.screenX + Math.max(0, (window.outerWidth - width) / 2))
            const top = Math.round(window.screenY + Math.max(0, (window.outerHeight - height) / 2))
            
            try {
              popup = window.open(
                'about:blank',
                'OzoGoogleAuthPopup',
                `width=${width},height=${height},left=${left},top=${top},toolbar=no,menubar=no,location=no,status=no,resizable=yes,scrollbars=yes`
              )
              if (popup && !popup.closed) {
                const sarthiPopup = isSarthiHost()
                const spinnerBg = sarthiPopup ? 'rgba(16, 185, 129, 0.2)' : 'rgba(255, 59, 48, 0.2)'
                const spinnerTop = sarthiPopup ? '#10b981' : '#ff3b30'
                popup.document.write(`
                  <!DOCTYPE html>
                  <html>
                    <head>
                      <title>${sarthiPopup ? 'OzoSarthi - Connecting to Google...' : 'Connecting to Google...'}</title>
                      <meta name="viewport" content="width=device-width, initial-scale=1.0">
                      <style>
                        body {
                          display: flex;
                          align-items: center;
                          justify-content: center;
                          height: 100vh;
                          margin: 0;
                          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                          background: #0d0d0d;
                          color: #ffffff;
                        }
                        .loader { text-align: center; padding: 24px; }
                        .spinner {
                          width: 40px;
                          height: 40px;
                          border: 3px solid ${spinnerBg};
                          border-top-color: ${spinnerTop};
                          border-radius: 50%;
                          animation: spin 0.8s linear infinite;
                          margin: 0 auto 16px;
                        }
                        @keyframes spin { to { transform: rotate(360deg); } }
                        .text { font-size: 15px; font-weight: 700; color: #f5f5f5; }
                        .sub { font-size: 11px; color: #888; margin-top: 6px; }
                      </style>
                    </head>
                    <body>
                      <div class="loader">
                        <div class="spinner"></div>
                        <div class="text">Connecting to Google Accounts...</div>
                        <div class="sub">Select your account in the window.</div>
                      </div>
                    </body>
                  </html>
                `)
              }
            } catch (pErr) {
              console.warn('[OZO Auth] Popup open warning:', pErr)
              popup = null
            }
          }

          const isPopupActive = popup && !popup.closed

          try {
            localStorage.setItem('ozo_auth_local_oauth_pending', String(Date.now()))
            if (isPopupActive) {
              localStorage.setItem('ozo_auth_popup_pending', String(Date.now()))
            } else {
              localStorage.removeItem('ozo_auth_popup_pending')
            }
          } catch (_) {}

          const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
              // Keep redirectTo clean without query params so exact-match Redirect URL allowlists in Supabase work seamlessly
              redirectTo: `${window.location.origin}/auth/callback`,
              queryParams: {
                prompt: 'select_account',
                access_type: 'offline',
              },
              skipBrowserRedirect: isPopupActive,
            },
          })

          if (error) {
            try {
              localStorage.removeItem('ozo_auth_local_oauth_pending')
              localStorage.removeItem('ozo_auth_popup_pending')
            } catch (_) {}
            if (popup && !popup.closed) popup.close()
            throw error
          }

          if (isPopupActive) {
            if (!data?.url) {
              if (popup && !popup.closed) popup.close()
              throw new Error('No authorization URL returned from auth provider')
            }

            popup.location.href = data.url
            popup.focus?.()

            return new Promise((resolve) => {
              let resolved = false
              let bc = null

              const cleanup = () => {
                window.removeEventListener('message', handleMessage)
                window.removeEventListener('storage', handleStorageSync)
                try { bc?.close() } catch (_) {}
                clearInterval(checkInterval)
                clearTimeout(timeout)
                try {
                  localStorage.removeItem('ozo_auth_local_oauth_pending')
                  localStorage.removeItem('ozo_auth_popup_pending')
                } catch (_) {}
                set({ isLoading: false })
              }

              const completePopupAuth = async (session) => {
                if (resolved) return
                resolved = true
                cleanup()
                try {
                  popup?.close()
                } catch (_) {}

                if (session?.access_token && session?.refresh_token) {
                  try {
                    await supabase.auth.setSession({
                      access_token: session.access_token,
                      refresh_token: session.refresh_token,
                    })
                  } catch (sErr) {
                    console.warn('[OZO Auth] setSession failed:', sErr)
                  }
                } else if (session?.user) {
                  set({
                    user: session.user,
                    isAuthenticated: true,
                    isLoading: false
                  })
                }

                await get().initializeAuth()

                // Cross-tab broadcast
                try {
                  if (typeof BroadcastChannel !== 'undefined') {
                    new BroadcastChannel('ozo_auth_sync_channel').postMessage({ type: 'AUTH_STATE_CHANGED' })
                  }
                  localStorage.setItem('ozo_auth_sync', Date.now().toString())
                } catch (_) {}

                resolve({ success: true, user: session?.user || get().user })
              }

              const handleMessage = async (event) => {
                const isTrustedOrigin = 
                  event.origin === window.location.origin ||
                  event.origin === 'https://ozomart.store' ||
                  event.origin === 'https://www.ozomart.store' ||
                  event.origin === 'https://ozosarthi.online' ||
                  event.origin === 'https://www.ozosarthi.online' ||
                  event.origin.includes('localhost') ||
                  event.origin.includes('127.0.0.1')

                if (!isTrustedOrigin) return

                if (event.data?.type === 'OZO_AUTH_SUCCESS') {
                  await completePopupAuth(event.data?.session)
                }
              }

              window.addEventListener('message', handleMessage)

              // Also listen for localStorage updates in case COOP resets window.opener/name
              const handleStorageSync = async (e) => {
                if (e.key === 'ozo-auth-token' || e.key === 'ozo_auth_sync') {
                  try {
                    const { data: { session } } = await supabase.auth.getSession()
                    if (session?.user) {
                      await completePopupAuth(session)
                    }
                  } catch (_) {}
                }
              }
              window.addEventListener('storage', handleStorageSync)

              // Also listen via BroadcastChannel in case browser COOP clears window.opener after Google OAuth
              if (typeof BroadcastChannel !== 'undefined') {
                try {
                  bc = new BroadcastChannel('ozo_auth_sync_channel')
                  bc.onmessage = async (evt) => {
                    if (evt?.data?.type === 'OZO_AUTH_POPUP_SUCCESS') {
                      await completePopupAuth(evt.data?.session)
                    }
                  }
                } catch (_) {}
              }

              // Watch for popup closing or shared SSO fallback
              const checkInterval = setInterval(async () => {
                if (!popup || popup.closed) {
                  if (resolved) return
                  clearInterval(checkInterval)
                  // Check if session got saved into localStorage
                  const { data: { session } } = await supabase.auth.getSession()
                  if (session?.user) {
                    resolved = true
                    cleanup()
                    await get().initializeAuth()
                    resolve({ success: true, user: session.user })
                    return
                  }
                  // Fallback: check shared cross-domain SSO cookie if Supabase fell back to sibling domain
                  try {
                    const sharedTokens = await pullSharedSsoSession()
                    if (sharedTokens?.access_token && sharedTokens?.refresh_token) {
                      const { data: restored } = await supabase.auth.setSession({
                        access_token: sharedTokens.access_token,
                        refresh_token: sharedTokens.refresh_token,
                      })
                      if (restored?.session?.user) {
                        resolved = true
                        cleanup()
                        await get().initializeAuth()
                        resolve({ success: true, user: restored.session.user })
                        return
                      }
                    }
                  } catch (_) {}
                  resolved = true
                  cleanup()
                  resolve({ success: false, error: 'Sign in cancelled' })
                }
              }, 600)

              // Timeout after 3 minutes
              const timeout = setTimeout(() => {
                if (!resolved) {
                  resolved = true
                  cleanup()
                  try {
                    popup?.close()
                  } catch (_) {}
                  resolve({ success: false, error: 'Sign in timed out' })
                }
              }, 180000)
            })
          }

          return { success: true, data }
        } catch (error) {
          console.error('Google sign in error:', error)
          toast.error(error.message || 'Failed to sign in with Google')
          set({ isLoading: false })
          return { success: false, error }
        }
      },

      // Sign out
      signOut: async (reason = '') => {
        try {
          // Unlink from OneSignal push notification service
          oneSignalLogout()

          // 1. Reset local store state instantly to make UI transition immediate
          set({
            user: null,
            profile: null,
            isAuthenticated: false,
            isAdmin: false,
            isLoading: false,
          })

          // Clear location store immediately as well
          try {
            useLocationStore.getState().clearLocation()
          } catch (err) {
            console.warn('Failed to clear location on signOut:', err)
          }

          // Clear other persisted user stores by dispatching an event to prevent circular dependencies
          // BUT preserve them if the session expired (so the user doesn't lose their cart/wishlist!)
          if (reason !== 'session_expired' && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('ozo-auth-signout', { detail: { reason } }))
          }

          // 2. Manually clear Supabase local storage key to guarantee session is deleted from the root
          if (typeof window !== 'undefined') {
            window.__ozo_access_token = null
          }
          localStorage.removeItem('ozo-auth-token')
          localStorage.removeItem('ozo-admin-token')
          sessionStorage.removeItem('ozo-admin-token')

          // 3. Clear shared cross-domain SSO cookie and trigger remote sign out in background
          if (reason !== 'session_expired') {
            clearSharedSsoSession()
          }
          supabase.auth.signOut().catch((apiError) => {
            console.warn('Supabase remote sign out failed in background:', apiError)
          })

          // 4. Show toast
          if (reason === 'session_expired') {
            toast.error('Your session has expired. Please sign in again.')
          } else {
            toast.success('Signed out successfully')
          }
          return { success: true }
        } catch (error) {
          console.error('Sign out error:', error)
          // Fallback cleanup
          set({
            user: null,
            profile: null,
            isAuthenticated: false,
            isAdmin: false,
            isLoading: false,
          })
          localStorage.removeItem('ozo-auth-token')
          localStorage.removeItem('ozo-admin-token')
          sessionStorage.removeItem('ozo-admin-token')
          try {
            useLocationStore.getState().clearLocation()
          } catch (err) {
            console.warn('Failed to clear location on fallback signOut:', err)
          }

          // Fallback stores clear (if not session expiration)
          if (reason !== 'session_expired' && typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('ozo-auth-signout', { detail: { reason } }))
          }

          if (reason === 'session_expired') {
            toast.error('Your session has expired. Please sign in again.')
          } else {
            toast.success('Signed out successfully')
          }
          return { success: true }
        }
      },

      // Update profile
      updateProfile: async (updates) => {
        try {
          set({ isLoading: true })
          const userId = get().user?.id

          if (!userId) throw new Error('User not authenticated')

          // Also sync phone / full_name updates to Supabase Auth metadata
          if (updates.phone || updates.full_name) {
            const metaUpdates = {}
            if (updates.phone) metaUpdates.phone = updates.phone
            if (updates.full_name) metaUpdates.full_name = updates.full_name
            try {
              await supabase.auth.updateUser({ data: metaUpdates })
            } catch (metaErr) {
              console.warn('[OZO Auth] Failed to sync auth user metadata:', metaErr)
            }
          }

          const { data, error } = await authHelpers.updateProfile(userId, updates)

          if (error) {
            console.error('Failed to update profile in database:', error)
            toast.error(error.message || 'Failed to update profile')
            set({ isLoading: false })
            return { success: false, error }
          }

          const enrichedProfile = enrichProfileRoles({ ...(get().profile || {}), ...data, isFallback: false })
          set({ profile: enrichedProfile, isLoading: false })
          toast.success('Profile updated successfully')
          return { success: true, data }
        } catch (error) {
          console.error('Update profile error:', error)
          toast.error(error.message || 'Failed to update profile')
          set({ isLoading: false })
          return { success: false, error }
        }
      },

      // Reset password
      resetPassword: async (email) => {
        try {
          set({ isLoading: true })
          const { error } = await authHelpers.resetPassword(email)

          if (error) throw error

          set({ isLoading: false })
          toast.success('Password reset link sent to your email')
          return { success: true }
        } catch (error) {
          console.error('Reset password error:', error)
          toast.error('Failed to send reset link')
          set({ isLoading: false })
          return { success: false, error }
        }
      },

      // Refresh profile
      refreshProfile: async () => {
        try {
          const userId = get().user?.id
          if (!userId) return

          const { data } = await authHelpers.getUserProfile(userId)
          if (data) {
            const enrichedProfile = enrichProfileRoles({ ...data, isFallback: false })
            set({
              profile: enrichedProfile,
              isAdmin: checkAdmin(enrichedProfile)
            })
          }
        } catch (error) {
          console.error('Refresh profile error:', error)
        }
      },

      // Scoping helper methods
      getScopedCities: () => {
        const profile = get().profile
        if (!profile) return []
        if (profile.isSuperAdmin) return []
        return (profile.roles || [])
          .filter(r => r.role === 'city_manager' && r.city_id)
          .map(r => r.city_id)
      },

      getScopedMarts: () => {
        const profile = get().profile
        if (!profile) return []
        if (profile.isSuperAdmin) return []
        return (profile.roles || [])
          .filter(r => r.role === 'mart_owner' && r.mart_id)
          .map(r => r.mart_id)
      },

      hasAccessToCity: (cityId) => {
        const profile = get().profile
        if (!profile) return false
        if (profile.isSuperAdmin) return true
        if (!cityId) return false
        return (profile.roles || []).some(r => r.role === 'city_manager' && r.city_id === cityId)
      },

      hasAccessToMart: (martId) => {
        const profile = get().profile
        if (!profile) return false
        if (profile.isSuperAdmin) return true
        if (!martId) return false
        return (profile.roles || []).some(r => r.role === 'mart_owner' && r.mart_id === martId)
      },
    }),
    {
      name: 'ozo-auth-storage',
      partialize: (state) => {
        const persistedProfile = (state.profile && !state.profile.isFallback) ? { ...state.profile } : null
        return {
          user: state.user,
          profile: persistedProfile,
          isAuthenticated: state.isAuthenticated,
          isAdmin: checkAdmin(persistedProfile),
        }
      },
    }
  )
)

if (typeof window !== 'undefined') {
  window.addEventListener('ozo-session-expired', () => {
    useAuthStore.getState().signOut('session_expired').catch(() => {})
  })

  // ─── Session Health Check on Tab Visibility ─────────────────────────────
  // When the user returns to a backgrounded/sleeping tab, the Supabase auto-
  // refresh timer may have been throttled by the browser and the JWT could be
  // expired. We re-validate the session proactively to prevent blank pages or
  // silent 401 failures on stale tokens.
  let lastVisibilityCheck = Date.now()

  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return

    // Throttle: only check if the tab was hidden for at least 2 minutes
    const elapsed = Date.now() - lastVisibilityCheck
    if (elapsed < 2 * 60 * 1000) return
    lastVisibilityCheck = Date.now()

    const store = useAuthStore.getState()
    if (!store.isAuthenticated || !store.user) return

    try {
      // getSession() returns the cached session; getUser() actually hits the
      // server and verifies the access token is still valid.
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()

      if (!session || sessionError) {
        console.warn('[authStore] Session invalid on tab refocus, signing out.')
        useAuthStore.getState().signOut('session_expired').catch(() => {})
        return
      }

      // If the token is close to expiry (within 60s), force a refresh
      if (session.expires_at) {
        const expiresInMs = (session.expires_at * 1000) - Date.now()
        if (expiresInMs < 60_000) {
          const { data, error } = await supabase.auth.refreshSession()
          if (error || !data.session) {
            console.warn('[authStore] Token refresh failed on tab refocus:', error)
            useAuthStore.getState().signOut('session_expired').catch(() => {})
          }
        }
      }
    } catch (err) {
      console.warn('[authStore] Visibility check failed:', err)
    }
  })

  // ─── Instant Cross-Tab & Cross-Window Session Synchronization ────────────
  // When the user logs in or out in another tab/popup window, immediately sync
  // auth state across all open tabs without requiring manual reload.
  window.addEventListener('storage', async (e) => {
    if (e.key === 'ozo-auth-token' || e.key === 'ozo_auth_sync') {
      try {
        await useAuthStore.getState().initializeAuth()
      } catch (err) {
        console.warn('[authStore] Cross-tab storage auth sync warning:', err)
      }
    }
  })

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      const authChannel = new BroadcastChannel('ozo_auth_sync_channel')
      authChannel.addEventListener('message', async (e) => {
        if (e.data?.type === 'AUTH_STATE_CHANGED') {
          try {
            await useAuthStore.getState().initializeAuth()
          } catch (err) {
            console.warn('[authStore] BroadcastChannel sync warning:', err)
          }
        }
      })
    } catch (_) {}
  }
}

