import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Stethoscope,
  Search,
  Star,
  MapPin,
  Calendar,
  Pill,
  ArrowRight,
  Phone,
  CheckCircle2,
  Building2,
  FileText,
  Upload,
  X,
  Activity,
  ChevronDown
} from 'lucide-react'
import { useCareStore } from '../../stores/careStore'
// import { useLocationStore } from '../../stores/locationStore'
import { CARE_MEDICINES_ENABLED } from '../../config/careConfig'
import SpecialtyIcon, { CARE_SPECIALTIES } from '../../utils/careIcons'
import DoctorCardHome from '../../components/care/DoctorCardHome'
import CareHeroSlider from '../../components/care/CareHeroSlider'
import SEO from '../../components/SEO'
import { SARTHI_ORIGIN, SARTHI_EMAIL, isSarthiHost } from '../../config/brandConfig'

export default function CareHome() {
  const navigate = useNavigate()
  const { specialty: routeSpecialty } = useParams()
  const doctorsSectionRef = useRef(null)
  const specialtiesSectionRef = useRef(null)
  const [showAllSpecialties, setShowAllSpecialties] = useState(true)
  // City label temporarily hidden from Verified Doctors heading until multi-city filtering is enabled
  // const { addressDetails, nearestCity } = useLocationStore()
  // const activeCityName = addressDetails?.city || nearestCity?.name || 'Aurangabad'
  const {
    doctors,
    selectedSpecialty,
    setSelectedSpecialty,
    searchQuery,
    setSearchQuery,
    fetchDoctors,
    themeConfig,
    fetchThemeConfig,
    isLoadingDoctors
  } = useCareStore()

  useEffect(() => {
    fetchThemeConfig()
    fetchDoctors()
  }, [])

  useEffect(() => {
    if (routeSpecialty) {
      setSelectedSpecialty(routeSpecialty)
    }
  }, [routeSpecialty, setSelectedSpecialty])

  const careHomeSchema = useMemo(() => {
    const doctorItems = (doctors || []).slice(0, 20).map((doc, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: {
        '@type': 'Physician',
        name: doc.full_name?.startsWith('Dr.') ? doc.full_name : `Dr. ${doc.full_name}`,
        url: `${SARTHI_ORIGIN}/care/doctor/${doc.id}`,
        medicalSpecialty: doc.specialty_slug ? doc.specialty_slug.replace(/[-_]/g, ' ') : 'General Medicine',
        ...(doc.city ? { areaServed: doc.city } : {})
      }
    }))

    return {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'MedicalOrganization',
          '@id': `${SARTHI_ORIGIN}/#organization`,
          name: 'OzoSarthi',
          alternateName: ['Ozo Sarthi', 'OzoSarthi', 'Ozo Sarathi', 'OZOsarthi', 'OzoSarthi Healthcare'],
          url: SARTHI_ORIGIN,
          logo: `${SARTHI_ORIGIN}/android-chrome-512x512.png`,
          email: SARTHI_EMAIL,
          description: 'Book doctors online on OzoSarthi (Ozo Sarthi). Connects patients with NMC-verified specialist doctors for instant OPD queue tokens and online video teleconsultations across Aurangabad, Patna, and Bihar.',
          areaServed: {
            '@type': 'State',
            name: 'Bihar',
            containedInPlace: { '@type': 'Country', name: 'India' }
          }
        },
        {
          '@type': 'WebSite',
          '@id': `${SARTHI_ORIGIN}/#website`,
          name: 'OzoSarthi',
          alternateName: ['Ozo Sarthi', 'OzoSarthi', 'Ozo Sarathi'],
          url: `${SARTHI_ORIGIN}/`,
          publisher: { '@id': `${SARTHI_ORIGIN}/#organization` },
          potentialAction: {
            '@type': 'SearchAction',
            target: `${SARTHI_ORIGIN}/?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
          }
        },
        ...(doctorItems.length > 0
          ? [
              {
                '@type': 'ItemList',
                name: 'Verified Doctors on OzoSarthi',
                itemListElement: doctorItems
              }
            ]
          : []),
        {
          '@type': 'FAQPage',
          mainEntity: [
            {
              '@type': 'Question',
              name: 'What is OzoSarthi (Ozo Sarthi)?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'OzoSarthi (Ozo Sarthi) is a digital healthcare platform where patients can book doctors online — choosing between NMC-verified clinic OPD queue tokens with ₹0 advance and live HD video teleconsultations.'
              }
            },
            {
              '@type': 'Question',
              name: 'How do I book doctors online or get an OPD token on OzoSarthi?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Browse specialists by medical field on OzoSarthi (ozosarthi.online), select a verified doctor, pick your preferred In-Clinic OPD or video consultation slot, and get an instant confirmed queue token.'
              }
            },
            {
              '@type': 'Question',
              name: 'Are doctors on OzoSarthi verified?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes, every practitioner on OzoSarthi undergoes National Medical Commission (NMC) / State Medical Council registration verification before appearing to patients.'
              }
            }
          ]
        }
      ]
    }
  }, [doctors])

  // Currently selected specialty details
  const currentSpecialty = CARE_SPECIALTIES.find(
    (s) => s.slug === selectedSpecialty || (s.aliases && s.aliases.includes(selectedSpecialty))
  )

  const handleSpecialtySelect = (slug) => {
    const nextSlug = selectedSpecialty === slug ? 'all' : slug
    setSelectedSpecialty(nextSlug)

    // Smooth scroll down to doctors section
    setTimeout(() => {
      if (doctorsSectionRef.current) {
        const headerOffset = 80
        const elementPosition = doctorsSectionRef.current.getBoundingClientRect().top
        const offsetPosition = elementPosition + window.pageYOffset - headerOffset
        window.scrollTo({
          top: offsetPosition,
          behavior: 'smooth'
        })
      }
    }, 60)
  }

  return (
    <div className="min-h-screen bg-gray-50/50 dark:bg-[#0c1015] text-left pb-28 md:pb-20 font-sans overflow-x-clip">
      <SEO
        title={
          currentSpecialty
            ? `Book ${currentSpecialty.title} Doctors Online | OzoSarthi (Ozo Sarthi)`
            : 'OzoSarthi (Ozo Sarthi) | Book Doctors Online, Live OPD Tokens & Teleconsultation'
        }
        description={
          currentSpecialty
            ? `Book verified ${currentSpecialty.title} doctors online on OzoSarthi (Ozo Sarthi). Get instant OPD clinic queue tokens with ₹0 advance or consult online via video in Aurangabad & Bihar.`
            : 'Book doctors online on OzoSarthi (Ozo Sarthi). Consult NMC-verified specialists, book instant OPD queue tokens with ₹0 advance, and video teleconsultations across Aurangabad, Patna & Bihar.'
        }
        keywords="OzoSarthi, Ozo Sarthi, ozosarthi, book doctors online, book doctor online, doctor appointment online, OPD token booking, verified doctors Aurangabad, Bihar doctors, online doctor consultation, pediatrician, gynecologist, dermatologist, cardiologist"
        canonical={
          currentSpecialty && isSarthiHost()
            ? `${SARTHI_ORIGIN}/care/speciality/${currentSpecialty.slug}`
            : isSarthiHost()
              ? `${SARTHI_ORIGIN}/`
              : 'https://www.ozomart.store/care'
        }
        siteName="OzoSarthi"
        schema={careHomeSchema}
      />
      
      {/* 1. HERO BANNER WITH CRISP PUNCHY VALUE PROP & 2 ACTION CARDS */}
      <section className="relative overflow-hidden pt-4 sm:pt-7 pb-6 sm:pb-10 px-3 xs:px-4 sm:px-6 lg:px-8 border-b border-gray-200/80 dark:border-white/5">
        {/* Dynamic mesh glow background based on theme */}
        <div 
          className="absolute -top-32 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full blur-3xl opacity-30 pointer-events-none"
          style={{ backgroundColor: themeConfig?.primary || '#059669' }}
        />

        <div className="max-w-7xl mx-auto relative z-10">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 sm:gap-8">
            
            {/* Left: Clean, Solid Headline & 2 Direct Action Buttons */}
            <div className="w-full max-w-2xl space-y-3.5 sm:space-y-4 min-w-0">
              
              {/* Clean Single-Line Status Badge */}
              <motion.div 
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 max-w-full select-none"
              >
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                </span>
                <span className="truncate">
                  {CARE_MEDICINES_ENABLED ? 'NMC Verified Doctors & 30m Pharmacy Network' : 'NMC Verified Doctors & Live OPD Queue Tokens'}
                </span>
              </motion.div>

              {/* Natural Heading (NO manual line breaks or broken fragments) */}
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.08 }}
              >
                <h1 className="text-2xl xs:text-3xl sm:text-4xl md:text-5xl font-display font-black text-slate-900 dark:text-white tracking-tight leading-tight">
                  {CARE_MEDICINES_ENABLED ? 'Book Doctors Online & Medicines in 30 Mins.' : 'Book Verified Doctors Online & Instant OPD Tokens.'}
                </h1>
              </motion.div>

              {/* 2 Clean, Solid Single-Line Action Buttons */}
              <motion.div 
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.14 }}
                className="grid grid-cols-2 gap-2.5 sm:gap-3.5 pt-1 w-full"
              >
                <Link
                  to="/care/my-appointments"
                  className="h-12 px-3.5 rounded-xl sm:rounded-2xl bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 hover:border-emerald-500/50 text-slate-800 dark:text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-xs hover:shadow-md transition-all active:scale-95 text-center min-w-0"
                >
                  <Calendar size={16} className="text-emerald-500 shrink-0" />
                  <span className="truncate">My Appointments</span>
                </Link>

                {CARE_MEDICINES_ENABLED ? (
                  <Link
                    to="/care/order-medicines"
                    className="h-12 px-3.5 rounded-xl sm:rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-950/20 hover:shadow-lg transition-all active:scale-95 text-center min-w-0"
                  >
                    <Pill size={16} className="shrink-0" />
                    <span className="truncate">Order Medicines</span>
                  </Link>
                ) : (
                  <button
                    type="button"
                    onClick={() => doctorsSectionRef.current?.scrollIntoView({ behavior: 'smooth' })}
                    className="h-12 px-3.5 rounded-xl sm:rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md shadow-emerald-950/20 hover:shadow-lg transition-all active:scale-95 text-center min-w-0 cursor-pointer"
                  >
                    <Stethoscope size={16} className="shrink-0" />
                    <span className="truncate">Browse Doctors</span>
                  </button>
                )}
              </motion.div>
            </div>

            {/* Right: Visual Care Hero Carousel (4 Slides with High-Res Images & Auto-Slide) */}
            <div className="w-full max-w-full lg:w-[480px] xl:w-[540px] lg:shrink-0 overflow-hidden">
              <CareHeroSlider />
            </div>
          </div>
        </div>
      </section>

      {/* 2. MEDICAL SPECIALTIES GRID */}
      <section className="max-w-7xl mx-auto px-3 xs:px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-4 sm:mb-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] xs:text-xs font-display font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Find Doctors By Clinical Field
              </span>
              <span className="text-[10px] xs:text-xs font-bold text-slate-400 bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-full">
                {CARE_SPECIALTIES.length} Specialities
              </span>
            </div>
            <h2 className="text-xl sm:text-3xl font-display font-black text-gray-900 dark:text-white mt-0.5 tracking-tight">
              Medical Specialities
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {selectedSpecialty !== 'all' && (
              <button
                onClick={() => setSelectedSpecialty('all')}
                className="text-xs font-display font-bold text-rose-500 hover:text-rose-600 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
              >
                <X size={13} />
                <span>Clear Filter</span>
              </button>
            )}

            <button
              onClick={() => setShowAllSpecialties(!showAllSpecialties)}
              className="text-xs font-display font-black text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{showAllSpecialties ? 'Show Top 8' : `Show All (${CARE_SPECIALTIES.length})`}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${showAllSpecialties ? 'rotate-180' : ''}`} />
            </button>
          </div>
        </div>

        <div 
          ref={specialtiesSectionRef}
          className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8 gap-3 sm:gap-3.5"
        >
          {(showAllSpecialties ? CARE_SPECIALTIES : CARE_SPECIALTIES.slice(0, 8)).map((spec) => {
            const isSelected = selectedSpecialty === spec.slug
            return (
              <button
                key={spec.slug}
                onClick={() => handleSpecialtySelect(spec.slug)}
                title={`${spec.title} - ${spec.subtitle || spec.description || ''}`}
                className={`p-3.5 sm:p-4 rounded-2xl sm:rounded-3xl border transition-all text-center flex flex-col items-center justify-center group active:scale-95 min-w-0 cursor-pointer ${
                  isSelected
                    ? 'border-emerald-500 bg-emerald-500/10 ring-2 ring-emerald-500/20 shadow-md scale-[1.02]'
                    : 'bg-white/90 dark:bg-[#161e27]/90 border-gray-200 dark:border-white/10 hover:border-emerald-500/40 dark:hover:border-emerald-500/40 hover:shadow-md'
                }`}
              >
                <div className="w-12 h-12 sm:w-13 sm:h-13 flex items-center justify-center mb-2 relative shrink-0 group-hover:scale-110 group-hover:-translate-y-0.5 transition-all duration-200">
                  <div 
                    className="absolute inset-1 rounded-2xl blur-md opacity-20 dark:opacity-30 group-hover:opacity-45 transition-opacity duration-200 pointer-events-none" 
                    style={{ backgroundColor: spec.accentColor }} 
                  />
                  <SpecialtyIcon slug={spec.slug} size={42} className="relative z-10 drop-shadow-sm" />
                </div>
                <div className="w-full min-w-0 flex items-center justify-center min-h-[32px]">
                  <span className="text-[11px] sm:text-xs font-display font-bold text-gray-900 dark:text-white leading-tight text-center break-normal line-clamp-2">
                    {spec.title}
                  </span>
                </div>
              </button>
            )
          })}
        </div>
      </section>


      {/* 3. VERIFIED DOCTORS LIST & SEARCH */}
      <section 
        ref={doctorsSectionRef}
        id="doctors-section"
        className="max-w-7xl mx-auto px-3 xs:px-4 sm:px-6 lg:px-8 py-3 sm:py-5 space-y-3 sm:space-y-4 scroll-mt-24"
      >
        
        {/* Dynamic Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <h2 className="text-lg xs:text-xl sm:text-2xl font-display font-black text-gray-900 dark:text-white tracking-tight">
              {currentSpecialty ? `${currentSpecialty.title} Specialists` : 'Verified Doctors'}
            </h2>
            {/* <span className="text-xs sm:text-sm font-sans text-gray-500 dark:text-gray-400">
              in {activeCityName}
            </span> */}
            <span className="text-[11px] sm:text-xs font-display font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
              {doctors.length} {doctors.length === 1 ? 'Doctor' : 'Doctors'}
            </span>

            {/* Active specialty badge with quick clear */}
            {currentSpecialty && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                <SpecialtyIcon slug={currentSpecialty.slug} size={15} />
                <span>{currentSpecialty.title}</span>
                <button
                  onClick={() => setSelectedSpecialty('all')}
                  className="hover:text-rose-500 ml-0.5 transition-colors cursor-pointer"
                  title="Remove specialty filter"
                >
                  <X size={12} />
                </button>
              </span>
            )}
          </div>

          {(searchQuery || selectedSpecialty !== 'all') && (
            <button
              onClick={() => { setSelectedSpecialty('all'); setSearchQuery('') }}
              className="text-xs font-display font-bold text-rose-500 hover:text-rose-600 px-2 py-1 rounded-lg transition-colors flex items-center gap-1 cursor-pointer shrink-0 self-start sm:self-auto"
            >
              <X size={13} />
              <span>Clear Filter</span>
            </button>
          )}
        </div>

        {/* Clean, Modern Search Bar */}
        <div className="relative">
          <Search className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-emerald-500 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search doctor, clinic, or specialty..."
            className="w-full bg-white dark:bg-[#121820] border border-slate-200/90 dark:border-white/10 rounded-2xl pl-10 sm:pl-11 pr-10 py-3 text-xs sm:text-sm font-sans font-medium text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all shadow-xs"
          />
          {searchQuery && (
            <button 
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-white transition-colors cursor-pointer"
              title="Clear Search"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Doctor Cards Grid */}
        {isLoadingDoctors ? (
          <div className="text-center py-20 text-gray-400 text-sm font-display font-bold animate-pulse">
            Loading verified doctors in your area...
          </div>
        ) : doctors.length === 0 ? (
          <div className="bg-white/60 dark:bg-[#161e27]/60 border border-dashed border-gray-200 dark:border-white/10 rounded-2xl sm:rounded-3xl p-8 sm:p-14 text-center">
            <Stethoscope className="w-12 h-12 text-gray-300 dark:text-white/20 mx-auto mb-3" />
            {selectedSpecialty !== 'all' || searchQuery.trim() ? (
              <>
                <h3 className="text-base font-display font-black text-gray-800 dark:text-gray-200">
                  {currentSpecialty 
                    ? `No ${currentSpecialty.title} Listed Yet` // previously included: in ${activeCityName}
                    : 'No Doctors Match Your Search'}
                </h3>
                <p className="text-xs font-sans text-gray-400 mt-1 max-w-sm mx-auto">
                  {currentSpecialty 
                    ? `Currently no doctor is registered under ${currentSpecialty.title}. You can browse all available doctors or explore other medical fields.`
                    : 'Try clearing search filters or choosing another specialty category.'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 mt-4">
                  <button
                    onClick={() => { setSelectedSpecialty('all'); setSearchQuery('') }}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-display font-bold shadow-md transition-colors cursor-pointer"
                  >
                    View All Doctors
                  </button>
                  <button
                    onClick={() => {
                      specialtiesSectionRef.current?.scrollIntoView({ behavior: 'smooth' })
                    }}
                    className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-display font-bold transition-colors cursor-pointer"
                  >
                    Browse Other Specialties
                  </button>
                </div>
              </>
            ) : (
              <>
                <h3 className="text-base font-display font-black text-gray-800 dark:text-gray-200">No Doctors Listed Yet</h3>
                <p className="text-xs font-sans text-gray-400 mt-1 max-w-sm mx-auto">
                  Verified medical specialists will appear here once onboarded.
                </p>
                <div className="flex items-center justify-center gap-3 mt-4">
                  <Link
                    to="/doctor"
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-display font-bold shadow-md transition-colors inline-flex items-center gap-2"
                  >
                    <Stethoscope size={14} />
                    <span>Are you a Doctor? Onboard Practice</span>
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 pt-2">
            {doctors.map((doc) => (
              <DoctorCardHome key={doc.id} doctor={doc} />
            ))}
          </div>
        )}
      </section>

      {/* 4. LOCAL PHARMACY BANNER (Hidden when medicines module disabled) */}
      {CARE_MEDICINES_ENABLED && (
        <section className="max-w-7xl mx-auto px-3 xs:px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          <div className="bg-gradient-to-r from-teal-900/90 to-emerald-950/90 text-white rounded-2xl sm:rounded-3xl p-5 sm:p-10 border border-teal-500/30 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 sm:gap-6 relative overflow-hidden shadow-2xl">
            <div className="space-y-2 max-w-xl relative z-10">
              <span className="text-[9px] xs:text-[10px] font-display font-black uppercase tracking-wider px-2.5 xs:px-3 py-1 rounded-full bg-teal-400/20 text-teal-300 border border-teal-400/30">
                Form 20/21 Licensed Pharmacy Network
              </span>
              <h3 className="text-xl sm:text-3xl font-display font-black tracking-tight leading-snug">
                Order Medicines from Your Local Chemist
              </h3>
              <p className="text-xs sm:text-sm text-teal-100/80 font-sans leading-relaxed">
                Upload doctor prescription or choose from e-Prescription vault. Genuine medicines delivered to your doorstep in 30 minutes with bill and batch guarantee.
              </p>
            </div>

            <div className="relative z-10 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0 w-full sm:w-auto">
              <Link
                to="/care/order-medicines"
                className="px-5 py-3 sm:px-6 sm:py-3.5 bg-white text-emerald-950 hover:bg-emerald-50 rounded-xl sm:rounded-2xl font-display font-black text-xs sm:text-sm shadow-xl flex items-center justify-center gap-2 transition-transform active:scale-95 text-center"
              >
                <Upload size={16} />
                <span>Upload Prescription Now</span>
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
