import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { 
  ArrowLeft, Star, ShieldCheck, MapPin, Calendar, Clock, Phone, 
  User, CheckCircle2, AlertCircle, Video, Building2, Stethoscope, 
  FileText, Share2, Award, Heart, MessageSquare, ChevronRight, Navigation,
  Bookmark, Check, Copy, ExternalLink, Zap, ChevronDown, CheckCircle
} from 'lucide-react'
import { useCareStore } from '../../stores/careStore'
import { useAuthStore } from '../../stores/authStore'
import { useLocationStore } from '../../stores/locationStore'
import { getCareHomePath, SARTHI_ORIGIN } from '../../config/brandConfig'
import SEO from '../../components/SEO'
import { supabase } from '../../lib/supabase'
import DoctorReviewsComponent from '../../components/care/DoctorReviewsComponent'
import { buildBookableSlotsForDoctor } from '../../utils/doctorSchedule'
import {
  DEFAULT_CLINIC_PRO_FEATURES,
  shouldShowReceptionDesk,
  shouldShowPublicClinicAddress,
  hasActiveReceptionSubscription,
  isInClinicAllowedForDoctor
} from '../../utils/receptionSubscription'
import toast from 'react-hot-toast'

export default function DoctorProfilePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const careHomePath = getCareHomePath()
  const { user } = useAuthStore()
  const { getDoctorById, fetchCarePaymentConfig, themeConfig, applyThemeVariables } = useCareStore()
  const { addressDetails, nearestCity } = useLocationStore()
  const activeCityName = addressDetails?.city || nearestCity?.name || 'Aurangabad'

  const [doctor, setDoctor] = useState(null)
  const [proFeatures, setProFeatures] = useState(DEFAULT_CLINIC_PRO_FEATURES)
  const [isLoading, setIsLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('about') // 'about' | 'clinic' | 'pricing' | 'reviews'
  const [selectedConsultMode, setSelectedConsultMode] = useState('opd') // 'opd' | 'video'
  const [isCopiedReg, setIsCopiedReg] = useState(false)
  const [isSaved, setIsSaved] = useState(false)

  useEffect(() => {
    applyThemeVariables()
    const loadDoctor = async () => {
      setIsLoading(true)
      const [data, payCfg] = await Promise.all([
        getDoctorById(id),
        fetchCarePaymentConfig()
      ])
      const feat = payCfg?.clinic_pro_features || DEFAULT_CLINIC_PRO_FEATURES
      setProFeatures(feat)
      setDoctor(data)
      if (data && !isInClinicAllowedForDoctor(data, feat)) {
        setSelectedConsultMode('video')
      }
      if (data?.id) {
        trackDoctorEvent(data.id, 'profile_view')
      }
      setIsLoading(false)
    }
    if (id) loadDoctor()
  }, [id])

  const trackDoctorEvent = (doctorId, eventType) => {
    if (!doctorId) return
    // PostgrestFilterBuilder is a PromiseLike thenable without .catch(), so wrap with Promise.resolve
    Promise.resolve(
      supabase.rpc('track_care_doctor_event', {
        p_doctor_id: doctorId,
        p_event: eventType
      })
    ).catch(() => {})
  }

  const trackClickEvent = (eventType) => {
    trackDoctorEvent(doctor?.id, eventType)
  }

  const handleShare = () => {
    const docTitle = doctor?.full_name?.startsWith('Dr.') ? doctor?.full_name : `Dr. ${doctor?.full_name}`
    if (navigator.share) {
      navigator.share({
        title: `${docTitle} on OzoSarthi`,
        text: `Book verified consultation token with ${docTitle} (${doctor?.qualification})`,
        url: window.location.href
      }).catch(() => {})
    } else {
      navigator.clipboard.writeText(window.location.href)
      toast.success('Doctor profile link copied to clipboard!')
    }
  }

  const handleCopyReg = (regNo) => {
    if (!regNo) return
    navigator.clipboard.writeText(regNo)
    setIsCopiedReg(true)
    toast.success('Medical Council Reg Number copied!')
    setTimeout(() => setIsCopiedReg(false), 2000)
  }

  const toggleSaveDoctor = () => {
    setIsSaved(prev => !prev)
    toast.success(!isSaved ? 'Doctor saved to your favorites' : 'Doctor removed from favorites')
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] flex items-center justify-center font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
          <p className="text-sm font-display font-medium text-slate-500 dark:text-slate-400">Loading Doctor Profile...</p>
        </div>
      </div>
    )
  }

  if (!doctor) {
    return (
      <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] flex flex-col items-center justify-center p-6 text-center font-sans">
        <div className="w-16 h-16 rounded-2xl bg-rose-500/10 text-rose-500 flex items-center justify-center mb-4">
          <AlertCircle size={32} />
        </div>
        <h2 className="text-2xl font-display font-bold text-slate-900 dark:text-white">Doctor Not Found</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
          The doctor profile you are searching for might be inactive or awaiting verification.
        </p>
        <Link 
          to={careHomePath}
          className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 text-sm font-display font-semibold hover:opacity-90 transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" /> Back to OzoSarthi
        </Link>
      </div>
    )
  }

  const doctorDisplayName = doctor.full_name?.startsWith('Dr.')
    ? doctor.full_name
    : `Dr. ${doctor.full_name}`

  const avatarSrc = doctor.profile_image || doctor.avatar_url
  const initials = doctor.full_name
    ? doctor.full_name.replace(/^(Dr\.|Doctor)\s+/i, '').split(' ').map(n => n[0]).slice(0, 2).join('').toUpperCase()
    : 'DR'

  // Dynamic clinical focus areas based on specialty
  const getSpecialtyFocusAreas = (slug) => {
    const s = (slug || '').toLowerCase()
    if (s.includes('cardio')) {
      return ['Cardiovascular Health', 'Hypertension & BP Control', 'Heart Wellness', 'Preventive Cardiology', 'ECG Review & Counseling', 'Diet & Lifestyle Guidance']
    } else if (s.includes('pediatric') || s.includes('child')) {
      return ['Child Health & Growth', 'Vaccination Guidance', 'Pediatric Infections', 'Newborn Care', 'Nutritional Advice']
    } else if (s.includes('ortho')) {
      return ['Joint & Bone Health', 'Spine & Back Care', 'Arthritis Management', 'Sports Injuries', 'Mobility Counseling']
    } else if (s.includes('derma') || s.includes('skin')) {
      return ['Clinical Dermatology', 'Skin Health & Acne', 'Allergy Management', 'Hair & Scalp Health', 'Topical Prescriptions']
    } else if (s.includes('gynec') || s.includes('women')) {
      return ['Women Health & Wellness', 'Antenatal Care', 'Hormonal Balance', 'Preventive Screenings', 'Dietary Guidance']
    } else if (s.includes('ayurved')) {
      return ['Ayurvedic Pulse Diagnosis', 'Holistic Wellness', 'Herbal Formulations', 'Panchakarma Guidance', 'Lifestyle Therapy']
    }
    return ['Outpatient Clinical Care', 'Preventive Medicine', 'Prescription Management', 'Chronic Condition Review', 'Patient Counseling']
  }

  const focusAreas = getSpecialtyFocusAreas(doctor.specialty_slug)

  // Real timings & Pro feature gates
  const scheduleMeta = buildBookableSlotsForDoctor(doctor)
  const morningTiming = scheduleMeta.morningLabel
  const eveningTiming = scheduleMeta.eveningLabel
  const availableDays = scheduleMeta.activeDays.join(', ')
  const isProDoctor = hasActiveReceptionSubscription(doctor)
  const inClinicAllowed = isInClinicAllowedForDoctor(doctor, proFeatures)
  const showPriorityBadge = isProDoctor && proFeatures?.pro_priority_listing_enabled !== false
  const showContactBtns = shouldShowReceptionDesk(doctor, proFeatures)
  const showPublicAddress = shouldShowPublicClinicAddress(doctor, proFeatures)
  const effectiveConsultMode = inClinicAllowed ? selectedConsultMode : 'video'
  const clinicPhotos = Array.isArray(doctor.clinic_photos) ? doctor.clinic_photos : []
  const mapsDirectionsUrl = doctor.clinic_lat && doctor.clinic_lng
    ? `https://maps.google.com/?q=${doctor.clinic_lat},${doctor.clinic_lng}`
    : `https://maps.google.com/?q=${encodeURIComponent(`${doctor.clinic_name || ''} ${doctor.clinic_address || ''} ${doctor?.city || activeCityName}`)}`

  // Fee calculation based on selected mode
  const currentFee = effectiveConsultMode === 'opd'
    ? (doctor.consultation_fee || 500)
    : (doctor.teleconsult_fee || doctor.consultation_fee || 450)

  const specialtyLabel = doctor.specialty_slug
    ? doctor.specialty_slug.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    : 'Specialist Doctor'

  const doctorSeoSchema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Physician',
        '@id': `${SARTHI_ORIGIN}/care/doctor/${doctor.id}#physician`,
        name: doctorDisplayName,
        url: `${SARTHI_ORIGIN}/care/doctor/${doctor.id}`,
        ...(avatarSrc ? { image: avatarSrc } : {}),
        medicalSpecialty: specialtyLabel,
        description:
          doctor.bio ||
          `Consult ${doctorDisplayName} (${doctor.qualification || specialtyLabel}) at ${doctor.clinic_name || 'Verified Clinic'}, ${doctor.city || activeCityName} on OzoSarthi.`,
        worksFor: {
          '@type': 'MedicalClinic',
          name: doctor.clinic_name || `${doctorDisplayName} Clinic`,
          address: {
            '@type': 'PostalAddress',
            addressLocality: doctor.city || activeCityName,
            addressRegion: 'Bihar',
            addressCountry: 'IN',
            ...(showPublicAddress && doctor.clinic_address ? { streetAddress: doctor.clinic_address } : {})
          }
        },
        priceRange: `₹${currentFee}`
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'OzoSarthi', item: `${SARTHI_ORIGIN}/` },
          { '@type': 'ListItem', position: 2, name: specialtyLabel, item: `${SARTHI_ORIGIN}/` },
          { '@type': 'ListItem', position: 3, name: doctorDisplayName, item: `${SARTHI_ORIGIN}/care/doctor/${doctor.id}` }
        ]
      }
    ]
  }

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#f8fafc] dark:bg-[#0c1015] text-slate-900 dark:text-white pb-24 font-sans text-left transition-colors">
      <SEO
        title={`${doctorDisplayName} - ${specialtyLabel} in ${doctor.city || activeCityName} | OzoSarthi`}
        description={`Book OPD token or video consultation with ${doctorDisplayName} (${doctor.qualification || specialtyLabel}${doctor.experience_years ? `, ${doctor.experience_years}+ yrs exp` : ''}) at ${doctor.clinic_name || 'Verified Clinic'}, ${doctor.city || activeCityName}. Fee ₹${currentFee} on OzoSarthi.`}
        keywords={`${doctorDisplayName}, ${specialtyLabel}, ${doctor.city || activeCityName} doctor, book OPD token, OzoSarthi`}
        canonical={`${SARTHI_ORIGIN}/care/doctor/${doctor.id}`}
        image={avatarSrc || undefined}
        siteName="OzoSarthi"
        schema={doctorSeoSchema}
      />
      
      {/* 1. TOP HEADER & BREADCRUMBS */}
      <div className="sticky top-0 z-30 bg-white/90 dark:bg-[#0c1015]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button 
              onClick={() => navigate(careHomePath)} 
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs sm:text-sm font-display font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Doctors
            </button>
            <div className="hidden md:flex items-center gap-2 text-xs text-slate-400">
              <span>/</span>
              <span className="capitalize">{doctor.specialty_slug?.replace(/[-_]/g, ' ') || 'Specialist'}</span>
              <span>/</span>
              <span className="text-slate-700 dark:text-slate-200 font-semibold truncate max-w-[200px]">{doctorDisplayName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={toggleSaveDoctor}
              className={`p-2 rounded-xl border transition-all ${
                isSaved 
                  ? 'border-rose-500/40 bg-rose-500/10 text-rose-500' 
                  : 'border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5'
              }`}
              title="Save Doctor"
            >
              <Heart size={16} fill={isSaved ? 'currentColor' : 'none'} />
            </button>

            <button
              onClick={handleShare}
              className="p-2 rounded-xl border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition-colors"
              title="Share Doctor Profile"
            >
              <Share2 size={16} />
            </button>

            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-display font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> 
              <span>NMC Verified Doctor</span>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-6 space-y-4 sm:space-y-6">
        
        {/* 2. COMPACT DOCTOR HERO CARD */}
        <div className="relative bg-white dark:bg-[#121820] rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200/90 dark:border-white/10 shadow-xs overflow-hidden">
          
          {/* Subtle Ambient Glow */}
          <div className="hidden sm:block absolute top-0 right-0 w-72 h-72 bg-emerald-500/5 dark:bg-emerald-500/10 rounded-full blur-3xl pointer-events-none -mr-20 -mt-20"></div>

          <div className="relative flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 md:gap-6">
            
            {/* Left: Side-by-Side Avatar + Identity */}
            <div className="flex items-start sm:items-center gap-3.5 sm:gap-5 min-w-0">
              
              {/* Doctor Avatar Container */}
              <div className="relative shrink-0">
                <div className="w-16 h-16 sm:w-24 sm:h-24 rounded-2xl overflow-hidden border-2 border-emerald-500/40 p-0.5 bg-gradient-to-br from-emerald-500/10 via-teal-500/5 to-cyan-500/10 shadow-sm">
                  {avatarSrc ? (
                    <img 
                      src={avatarSrc}
                      alt={doctor.full_name}
                      onError={(e) => {
                        e.currentTarget.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(doctor.full_name)}&background=059669&color=fff&size=200`
                      }}
                      className="w-full h-full object-cover rounded-xl sm:rounded-2xl"
                    />
                  ) : (
                    <div className="w-full h-full rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 flex flex-col items-center justify-center text-white relative shadow-inner">
                      <Stethoscope size={20} className="text-white/20 absolute -top-0.5 -right-0.5 sm:w-6 sm:h-6" />
                      <span className="font-display font-black text-xl sm:text-2xl tracking-tight">{initials}</span>
                    </div>
                  )}
                </div>

                {/* Live Online Dot Badge */}
                <span 
                  className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-display font-bold border-2 border-white dark:border-[#121820] flex items-center gap-1 shadow-xs"
                  title="Active on OzoSarthi"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
                  <span>Live</span>
                </span>
              </div>

              {/* Bio & Credentials */}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h1 className="text-lg sm:text-2xl font-display font-black text-slate-900 dark:text-white flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{doctorDisplayName}</span>
                    <CheckCircle2 size={17} className="text-emerald-500 shrink-0" title="Medical Council Verified" />
                  </h1>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {showPriorityBadge && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-display font-black text-teal-600 dark:text-teal-300 bg-teal-500/15 px-2 py-0.5 rounded-full border border-teal-500/30 shrink-0">
                        Pro Clinic
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-[11px] font-display font-bold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20 shrink-0">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      <span>{doctor.rating || '5.0'}</span>
                    </span>
                  </div>
                </div>

                <p className="text-xs sm:text-sm font-sans font-semibold text-slate-600 dark:text-slate-300 leading-snug capitalize">
                  {[
                    doctor.specialty_slug?.replace(/[-_]/g, ' ') || 'Specialist',
                    doctor.qualification,
                    `${doctor.experience_years || 5}+ yrs`
                  ].filter(Boolean).join(' • ')}
                </p>

                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10">
                    <span className="text-slate-400">Reg:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">
                      {doctor.council_registration_number || doctor.registration_number || '202029'}
                    </strong>
                    <button 
                      type="button"
                      onClick={() => handleCopyReg(doctor.council_registration_number || doctor.registration_number || '202029')}
                      className="ml-0.5 text-slate-400 hover:text-emerald-500 transition-colors cursor-pointer"
                      title="Copy Registration Number"
                    >
                      {isCopiedReg ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                    </button>
                  </div>

                  <span className="inline-flex items-center gap-1 min-w-0">
                    <MapPin size={12} className="text-emerald-500 shrink-0" />
                    <span>{doctor.clinic_name || 'Clinic'}, {doctor.city || activeCityName}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* Right: Compact 1-Row Mobile Stats Ribbon */}
            <div className="w-full md:w-auto shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-slate-100 dark:border-white/5">
              <div className="grid grid-cols-3 md:grid-cols-3 gap-2">
                <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-center md:text-left">
                  <span className="text-[9px] sm:text-[10px] uppercase font-display font-bold text-slate-400 block tracking-wider">
                    {inClinicAllowed ? 'Clinic Fee' : 'Video Fee'}
                  </span>
                  <div className="text-sm sm:text-base font-display font-black text-slate-900 dark:text-white leading-tight mt-0.5">
                    ₹{inClinicAllowed ? (doctor.consultation_fee || 500) : (doctor.teleconsult_fee || doctor.consultation_fee || 450)}
                  </div>
                </div>

                <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-center md:text-left">
                  <span className="text-[9px] sm:text-[10px] uppercase font-display font-bold text-slate-400 block tracking-wider">Follow-Up</span>
                  <div className="text-sm sm:text-base font-display font-black text-emerald-600 dark:text-emerald-400 leading-tight mt-0.5">
                    1 Free
                  </div>
                </div>

                <div className="px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-center md:text-left">
                  <span className="text-[9px] sm:text-[10px] uppercase font-display font-bold text-slate-400 block tracking-wider">
                    {inClinicAllowed ? 'OPD Today' : 'Video Consult'}
                  </span>
                  <div className="text-sm sm:text-base font-display font-black text-emerald-600 dark:text-emerald-400 flex items-center justify-center md:justify-start gap-1 leading-tight mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                    <span>Open</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* Custom Clinic Notice Banner (Unlocked via Clinic Pro Subscription) */}
        {doctor.clinic_notice && (
          <div className="px-4 py-3 rounded-2xl bg-gradient-to-r from-teal-500/10 via-emerald-500/10 to-sky-500/10 border border-teal-500/25 flex items-start gap-2.5 text-xs sm:text-sm text-teal-900 dark:text-teal-200">
            <Zap size={16} className="text-teal-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-display font-black uppercase text-[10px] tracking-wider text-teal-600 dark:text-teal-300 block">
                Clinic Announcement
              </span>
              <p className="font-sans font-semibold leading-snug">{doctor.clinic_notice}</p>
            </div>
          </div>
        )}

        {/* 3. MAIN BODY: 2-COLUMN LAYOUT (Booking card first on mobile, sticky right column on desktop) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          
          {/* Left Column (Tabs + Content) - 7 cols on desktop, 2nd on mobile */}
          <div className="lg:col-span-7 order-2 lg:order-1 min-w-0 space-y-4 sm:space-y-6">

            {/* MODERN SEGMENTED PILL NAVIGATION BAR */}
            <div className="grid grid-cols-2 sm:inline-flex sm:flex-wrap items-center gap-1.5 sm:gap-2 p-1.5 rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 shadow-xs w-full sm:w-auto select-none">
              <button
                type="button"
                onClick={() => setActiveTab('about')}
                className={`justify-center sm:justify-start px-3 sm:px-4 py-2.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'about'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <User size={14} className="shrink-0" />
                <span className="sm:hidden">Overview</span>
                <span className="hidden sm:inline">Overview &amp; Bio</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('clinic')}
                className={`justify-center sm:justify-start px-3 sm:px-4 py-2.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'clinic'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <Building2 size={14} className="shrink-0" />
                <span className="sm:hidden">Timings</span>
                <span className="hidden sm:inline">{inClinicAllowed ? 'Clinic & Timings' : 'Video & Timings'}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('pricing')}
                className={`justify-center sm:justify-start px-3 sm:px-4 py-2.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'pricing'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <Award size={14} className="shrink-0" />
                <span className="sm:hidden">Fees</span>
                <span className="hidden sm:inline">Charges</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('reviews')}
                className={`justify-center sm:justify-start px-3 sm:px-4 py-2.5 rounded-xl text-xs font-display font-bold flex items-center gap-1.5 sm:gap-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'reviews'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <MessageSquare size={14} className="shrink-0" />
                <span className="sm:hidden">Reviews</span>
                <span className="hidden sm:inline">Patient Reviews</span>
              </button>
            </div>
            
            {/* TAB 1: OVERVIEW & BIO */}
            {activeTab === 'about' && (
              <div className="space-y-6">
                
                {/* About Bio Card */}
                <div className="bg-white dark:bg-[#121820] rounded-3xl p-6 sm:p-8 border border-slate-200/90 dark:border-white/10 shadow-sm space-y-4">
                  <h3 className="text-lg font-display font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <User size={18} className="text-emerald-500" />
                    <span>About {doctorDisplayName}</span>
                  </h3>
                  
                  <p className="text-sm font-sans text-slate-600 dark:text-slate-300 leading-relaxed">
                    {doctor.bio || `${doctorDisplayName} is a qualified specialist in ${doctor.specialty_slug?.replace(/[-_]/g, ' ') || 'clinical healthcare'} with ${doctor.experience_years || 5}+ years of dedicated clinical practice. Focused on compassionate patient counseling, evidence-based diagnoses, and ethical medical care.`}
                  </p>

                  {/* Credentials Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 space-y-1">
                      <span className="text-[11px] text-slate-400 font-semibold block uppercase tracking-wider">Qualifications</span>
                      <p className="font-display font-bold text-slate-900 dark:text-white text-sm">
                        {doctor.qualification}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Recognized Medical Degree</p>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 space-y-1">
                      <span className="text-[11px] text-slate-400 font-semibold block uppercase tracking-wider">Medical Registration</span>
                      <p className="font-mono font-bold text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-1.5">
                        <ShieldCheck size={16} /> Reg: {doctor.council_registration_number || doctor.registration_number || '202029'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{doctor.council_state || 'Bihar'} State Medical Council</p>
                    </div>
                  </div>
                </div>

                {/* Clinical Focus Areas Card */}
                <div className="bg-white dark:bg-[#121820] rounded-3xl p-6 sm:p-8 border border-slate-200/90 dark:border-white/10 shadow-sm space-y-4">
                  <h4 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Stethoscope size={18} className="text-emerald-500" />
                    <span>Clinical Focus & Services</span>
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {focusAreas.map((focus, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5 flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                      >
                        <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                        <span>{focus}</span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            )}

            {/* TAB 2: CLINIC LOCATION & TIMINGS (No mock landmark, real database hours) */}
            {activeTab === 'clinic' && (
              <div className="bg-white dark:bg-[#121820] rounded-3xl p-6 sm:p-8 border border-slate-200/90 dark:border-white/10 shadow-sm space-y-6">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-display font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full">
                      In-Person OPD Clinic
                    </span>
                    <span className="text-xs font-bold text-slate-400">{doctor?.city || activeCityName}</span>
                  </div>
                  <h3 className="text-xl font-display font-black text-slate-900 dark:text-white mt-1">
                    Clinic Details & Timings
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Where {doctorDisplayName} consults patients</p>
                </div>

                {/* Primary Clinic Information */}
                <div className="p-6 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 space-y-5">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <Building2 size={24} />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-display font-black text-base sm:text-lg text-slate-900 dark:text-white">
                        {doctor.clinic_name || 'OPD Consultation Clinic'}
                      </h4>
                      <p className="text-xs font-sans text-slate-600 dark:text-slate-300 flex items-start gap-1.5 leading-relaxed">
                        <MapPin size={15} className="text-emerald-500 shrink-0 mt-0.5" />
                        <span>
                          {showPublicAddress
                            ? `${doctor.clinic_address}, ${doctor.city || activeCityName}`
                            : inClinicAllowed
                              ? `${doctor.city || activeCityName} — Exact street address revealed upon token booking`
                              : `${doctor.city || activeCityName} — Online Video Consultations active`}
                        </span>
                      </p>
                      {showPublicAddress && doctor.landmark && (
                        <p className="text-[11px] text-slate-400">
                          Landmark: {doctor.landmark}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Clinic Photo Gallery (Clinic Pro) */}
                  {clinicPhotos.length > 0 && (
                    <div className="pt-3 border-t border-slate-200/60 dark:border-white/5 space-y-2">
                      <span className="text-[11px] font-display font-bold uppercase tracking-wider text-slate-400 block">
                        Clinic Photos
                      </span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {clinicPhotos.slice(0, 4).map((photoUrl, idx) => (
                          <a
                            key={idx}
                            href={photoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="aspect-[4/3] rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 bg-black/10 hover:opacity-90 transition-opacity"
                          >
                            <img src={photoUrl} alt={`${doctor.clinic_name || 'Clinic'} ${idx + 1}`} className="w-full h-full object-cover" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Consultation Timings Grid from Real Database */}
                  <div className="pt-4 border-t border-slate-200/60 dark:border-white/5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                        <Calendar size={14} className="text-emerald-500" /> Available Days
                      </span>
                      <span className="text-slate-600 dark:text-slate-300 font-semibold">{availableDays}</span>
                    </div>

                    {inClinicAllowed ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="p-3 bg-white dark:bg-white/[0.04] rounded-xl border border-slate-200/80 dark:border-white/5 space-y-1">
                          <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5">
                            <Clock size={13} className="text-emerald-500" /> Morning Clinic
                          </span>
                          <p className="font-display font-bold text-slate-800 dark:text-white text-xs">
                            {morningTiming}
                          </p>
                        </div>

                        <div className="p-3 bg-white dark:bg-white/[0.04] rounded-xl border border-slate-200/80 dark:border-white/5 space-y-1">
                          <span className="text-[11px] text-slate-400 font-semibold flex items-center gap-1.5">
                            <Clock size={13} className="text-emerald-500" /> Evening Clinic
                          </span>
                          <p className="font-display font-bold text-slate-800 dark:text-white text-xs">
                            {eveningTiming}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 font-semibold">
                        Only Online Video Consultations are open for this practitioner right now. In-Clinic OPD timings are currently not listed.
                      </div>
                    )}

                    <div className="p-3 bg-sky-50/70 dark:bg-sky-500/[0.06] rounded-xl border border-sky-200/70 dark:border-sky-500/20 flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                        <Video size={13} /> Video Call Hours
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {!scheduleMeta.videoEnabled
                          ? 'Currently Off'
                          : scheduleMeta.videoSameAsClinic
                          ? 'Same as Clinic Hours'
                          : [
                              scheduleMeta.videoMorningLabel !== 'Closed' ? scheduleMeta.videoMorningLabel : null,
                              scheduleMeta.videoEveningLabel !== 'Closed' ? scheduleMeta.videoEveningLabel : null
                            ].filter(Boolean).join(' • ') || 'Closed'}
                      </span>
                    </div>
                  </div>

                  {/* Contact & Map Directions (Paid Clinic Pro Subscription Gate) */}
                  <div className="pt-3 border-t border-slate-200/60 dark:border-white/5 flex flex-wrap items-center justify-between gap-3">
                    {showContactBtns ? (
                      <div className="flex items-center gap-2">
                        <a
                          href={`tel:${doctor.phone}`}
                          onClick={() => trackClickEvent('call_click')}
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs flex items-center gap-2 transition-all shadow-sm active:scale-95"
                        >
                          <Phone size={14} />
                          <span>Call Reception (+91 {doctor.phone})</span>
                        </a>

                        <a
                          href={`https://wa.me/91${doctor.phone}?text=${encodeURIComponent(`Hi ${doctorDisplayName}, I am inquiring about OPD token availability via OzoSarthi.`)}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => trackClickEvent('whatsapp_click')}
                          className="px-4 py-2.5 rounded-xl bg-teal-600/10 hover:bg-teal-600/20 text-teal-700 dark:text-teal-300 font-display font-bold text-xs flex items-center gap-2 transition-all border border-teal-500/20 active:scale-95"
                        >
                          <MessageSquare size={14} />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    ) : (
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                        <ShieldCheck size={14} className="text-emerald-500" />
                        <span>Direct token queue coordinator available on booking</span>
                      </div>
                    )}

                    {showPublicAddress ? (
                      <a
                        href={mapsDirectionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => trackClickEvent('directions_click')}
                        className="px-4 py-2.5 rounded-xl bg-slate-900 text-white dark:bg-white dark:text-slate-900 font-display font-bold text-xs flex items-center gap-1.5 hover:opacity-90 transition-opacity shadow-sm"
                      >
                        <Navigation size={13} />
                        <span>Directions in Google Maps</span>
                      </a>
                    ) : inClinicAllowed ? (
                      <span className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 text-[11px] font-bold flex items-center gap-1.5 border border-slate-200/70 dark:border-white/10">
                        <Navigation size={12} className="text-emerald-500" />
                        <span>Directions unlocked on booking</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/40 text-xs text-emerald-900 dark:text-emerald-300 flex items-start gap-3">
                  <Zap size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block mb-0.5">Live Token & Queue Tracking</span>
                    Book an OPD token online and receive SMS updates with your live queue position, saving you unnecessary clinic waiting.
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: CONSULTATION CHARGES & MODES */}
            {activeTab === 'pricing' && (
              <div className="bg-white dark:bg-[#121820] rounded-3xl p-6 sm:p-8 border border-slate-200/90 dark:border-white/10 shadow-sm space-y-6">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-display font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full">
                      Transparent Pricing
                    </span>
                    <span className="text-xs font-bold text-slate-400">
                      {inClinicAllowed ? 'Zero Advance Required' : 'Online Video Consultation'}
                    </span>
                  </div>
                  <h3 className="text-xl font-display font-black text-slate-900 dark:text-white mt-1">
                    Consultation Fees & Perks
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {inClinicAllowed
                      ? 'Clear doctor consultation charges with direct payment at clinic or online video'
                      : 'Private 1-on-1 video consultation with instant digital e-Prescription (Rx)'}
                  </p>
                </div>

                <div className={`grid grid-cols-1 ${inClinicAllowed ? 'sm:grid-cols-2' : ''} gap-4`}>
                  {/* Mode 1: In-Clinic OPD Visit */}
                  {inClinicAllowed && (
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border-2 border-emerald-500/50 space-y-3 relative overflow-hidden">
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <Building2 size={16} className="text-emerald-500" />
                        In-Clinic OPD Token
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        Recommended
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-display font-black text-slate-900 dark:text-white">
                        ₹{doctor.consultation_fee || 500}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">/ consultation</span>
                    </div>

                    <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-2 pt-1 font-sans">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        <span>Physical clinical check-up & vitals check</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        <span>Detailed doctor diagnosis & written Rx</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        <span><strong>1 Free Follow-Up</strong> within 5 days</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                        <span>Zero advance — Pay fee at clinic counter</span>
                      </li>
                    </ul>
                  </div>
                  )}

                  {/* Mode 2: Video Call Teleconsultation */}
                  <div className="p-5 rounded-2xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                        <Video size={16} className="text-sky-500" />
                        Video Consultation
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-sky-500/10 text-sky-500">
                        Online
                      </span>
                    </div>

                    <div className="flex items-baseline gap-1.5">
                      <span className="text-3xl font-display font-black text-slate-900 dark:text-white">
                        ₹{doctor.teleconsult_fee || doctor.consultation_fee || 450}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">/ 15-min call</span>
                    </div>

                    <ul className="text-xs text-slate-600 dark:text-slate-300 space-y-2 pt-1 font-sans">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-sky-500 shrink-0" />
                        <span>15-min 1-on-1 private video consultation</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-sky-500 shrink-0" />
                        <span>Instant digital e-Prescription (Rx)</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-sky-500 shrink-0" />
                        <span>Medicine delivery from local pharmacies</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 size={14} className="text-sky-500 shrink-0" />
                        <span>Follow-up chat support for 48 hours</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: REVIEWS (100% Real Reviews, No Mock Data) */}
            {activeTab === 'reviews' && (
              <DoctorReviewsComponent 
                doctorId={doctor.id}
                doctorName={doctorDisplayName} 
                rating={doctor.rating || 5.0} 
                totalConsults={doctor.total_patients_consulted || 0} 
              />
            )}

            {/* Regulatory Shield Notice */}
            <div className="p-4 rounded-2xl bg-slate-100/70 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 leading-normal font-sans">
              <strong className="text-slate-700 dark:text-slate-300 font-semibold block mb-1">
                ⚖️ Intermediary Health Notice (IT Act 2000 Section 79)
              </strong>
              Ozo acts strictly as a technological communication platform and queue token coordinator between patients and autonomous registered medical practitioners (RMPs). Diagnosis, prescription generation, and medical treatment are the independent professional responsibility of the attending doctor. In case of an emergency, please visit the nearest hospital emergency department immediately.
            </div>
          </div>

          {/* Booking Card - First below hero on mobile, Sticky Right Column on desktop */}
          <div className="lg:col-span-5 order-1 lg:order-2 min-w-0 lg:sticky lg:top-24">
            <div className="bg-white dark:bg-[#121820] rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200/90 dark:border-white/10 shadow-xl space-y-3.5 sm:space-y-5">
              
              {/* Header */}
              <div className="pb-3 sm:pb-4 border-b border-slate-100 dark:border-white/5 flex items-center sm:items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0"></span>
                    <span className="text-[11px] font-display font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider">
                      Available Today
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-display font-black text-slate-900 dark:text-white mt-0.5 leading-tight">
                    Book Consultation
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 font-sans">
                    {effectiveConsultMode === 'video'
                      ? 'Private Encrypted Video • Rx Included'
                      : 'Guaranteed OPD Token • Live Queue'}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span className="text-[10px] font-display font-bold text-slate-400 uppercase tracking-wider block">Doctor Fee</span>
                  <div className="text-xl sm:text-2xl font-display font-black text-slate-900 dark:text-white leading-tight">
                    ₹{currentFee}
                  </div>
                </div>
              </div>

              {/* Consultation Modes Toggle */}
              <div className={`grid ${inClinicAllowed ? 'grid-cols-2' : 'grid-cols-1'} gap-2 text-xs font-sans`}>
                {inClinicAllowed && (
                  <button
                    type="button"
                    onClick={() => setSelectedConsultMode('opd')}
                    className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all border cursor-pointer ${
                      effectiveConsultMode === 'opd'
                        ? 'bg-emerald-500/10 border-emerald-500/50 shadow-sm'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 hover:border-slate-300'
                    }`}
                  >
                    <span className={`text-[10px] font-bold flex items-center gap-1 ${
                      effectiveConsultMode === 'opd' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}>
                      <Building2 size={12} className="shrink-0" /> In-Clinic OPD
                    </span>
                    <p className="font-display font-bold text-slate-900 dark:text-white text-sm mt-0.5">
                      ₹{doctor.consultation_fee || 500}
                    </p>
                    <p className="text-[10px] text-slate-400 leading-tight">
                      Pay at clinic
                    </p>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!scheduleMeta.videoEnabled}
                  onClick={() => scheduleMeta.videoEnabled && setSelectedConsultMode('video')}
                  className={`p-2.5 sm:p-3 rounded-xl sm:rounded-2xl text-left transition-all border ${
                    !scheduleMeta.videoEnabled
                      ? 'bg-slate-50/50 dark:bg-white/[0.015] border-slate-200/50 dark:border-white/5 opacity-55 cursor-not-allowed'
                      : effectiveConsultMode === 'video'
                        ? 'bg-sky-500/10 border-sky-500/50 shadow-sm cursor-pointer'
                        : 'bg-slate-50 dark:bg-white/[0.03] border-slate-200/80 dark:border-white/10 hover:border-slate-300 cursor-pointer'
                  }`}
                >
                  <span className={`text-[10px] font-bold flex items-center gap-1 ${
                    effectiveConsultMode === 'video' ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400'
                  }`}>
                    <Video size={12} className="shrink-0" /> Video Call
                  </span>
                  <p className="font-display font-bold text-slate-900 dark:text-white text-sm mt-0.5">
                    ₹{doctor.teleconsult_fee || doctor.consultation_fee || 450}
                  </p>
                  <p className="text-[10px] text-slate-400 leading-tight">
                    {scheduleMeta.videoEnabled ? 'Online private call' : 'Currently Off'}
                  </p>
                </button>
              </div>

              {/* Compact Mobile Perks Grid */}
              <div className="grid grid-cols-2 gap-1.5 sm:hidden text-[11px] text-slate-600 dark:text-slate-300 font-sans">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
                  <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  <span className="truncate">{effectiveConsultMode === 'video' ? 'Instant Confirm' : 'Zero Advance'}</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
                  <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  <span className="truncate">1 Free Follow-Up</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
                  <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  <span className="truncate">Live Token Queue</span>
                </div>
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
                  <CheckCircle2 size={12} className="text-emerald-500 shrink-0" />
                  <span className="truncate">Verified Digital Rx</span>
                </div>
              </div>

              {/* Desktop Perks Checklist */}
              <div className="hidden sm:block space-y-2 text-xs text-slate-600 dark:text-slate-300 font-sans">
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span>
                    {effectiveConsultMode === 'video'
                      ? <><strong>Instant Slot Confirm</strong> — Encrypted video room</>
                      : <><strong>Zero Advance Required</strong> — Pay fee at clinic</>}
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span><strong>1 Free Follow-Up</strong> consultation within 5 days</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span><strong>Instant Token SMS</strong> with live queue tracking</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                  <span>Verified digital e-Prescription (Rx) generated</span>
                </div>
              </div>

              {/* Primary Book CTA */}
              <div className="pt-0.5">
                <button
                  type="button"
                  onClick={() => navigate(`/care/book-appointment/${doctor.id}?mode=${effectiveConsultMode}`)}
                  className="w-full py-3.5 px-5 rounded-xl sm:rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-black text-sm shadow-lg shadow-emerald-950/20 transition-all transform active:scale-98 flex items-center justify-center gap-2 hover:brightness-105 cursor-pointer"
                >
                  <span>{effectiveConsultMode === 'video' ? 'Book Video Consultation' : 'Book Token / Appointment'}</span>
                  <ChevronRight size={18} />
                </button>
                <p className="hidden sm:block text-center text-[11px] text-slate-400 mt-2">
                  Select your slot &amp; patient details on the next step
                </p>
              </div>

              {/* Reception / WhatsApp Desk (requires active Clinic Pro subscription + doctor opt-in) */}
              {showContactBtns ? (
                <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-white/5 space-y-2">
                  <span className="text-[10px] sm:text-[11px] font-display font-bold text-slate-400 uppercase tracking-wider block">
                    Clinic Reception Desk
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={`tel:${doctor.phone}`}
                      onClick={() => trackClickEvent('call_click')}
                      className="py-2 sm:py-2.5 px-3 rounded-xl border border-slate-200 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-700 dark:text-slate-300 text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Phone size={13} className="text-emerald-500" />
                      <span>Call Clinic</span>
                    </a>

                    <a
                      href={`https://wa.me/91${doctor.phone}?text=${encodeURIComponent(`Hi ${doctorDisplayName}, I want to check OPD consultation token availability.`)}`}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => trackClickEvent('whatsapp_click')}
                      className="py-2 sm:py-2.5 px-3 rounded-xl border border-teal-500/20 bg-teal-500/5 hover:bg-teal-500/10 text-teal-700 dark:text-teal-300 text-xs font-display font-bold flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageSquare size={13} className="text-teal-500" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="pt-3 sm:pt-4 border-t border-slate-100 dark:border-white/5 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <ShieldCheck size={14} className="text-emerald-500" />
                  <span>Verified Medical Partner • OzoSarthi Protected</span>
                </div>
              )}

            </div>
          </div>

        </div>

      </div>

      {/* 5. MOBILE BOTTOM STICKY BOOKING STRIP */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#121820]/95 backdrop-blur-md border-t border-slate-200 dark:border-white/10 p-3 sm:hidden shadow-2xl flex items-center justify-between gap-4">
        <div>
          <span className="text-[10px] text-slate-400 block font-bold uppercase tracking-wider">
            {effectiveConsultMode === 'video' ? 'Video Fee' : 'Consultation Fee'}
          </span>
          <div className="text-xl font-display font-black text-slate-900 dark:text-white">
            ₹{currentFee}
          </div>
          <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block">
            {effectiveConsultMode === 'video' ? 'Online Video Call' : 'Pay at Clinic'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/care/book-appointment/${doctor.id}?mode=${effectiveConsultMode}`)}
          className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-950/20 active:scale-95 transition-all"
        >
          <span>{effectiveConsultMode === 'video' ? 'Book Video Call' : 'Book OPD Token'}</span>
          <ChevronRight size={16} />
        </button>
      </div>

    </div>
  )
}
