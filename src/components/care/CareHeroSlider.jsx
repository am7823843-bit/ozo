import React, { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { 
  ChevronLeft, 
  ChevronRight, 
  Pill, 
  Stethoscope, 
  ArrowRight, 
  Sparkles,
  Activity
} from 'lucide-react'

const ALL_SLIDES = [
  {
    id: 1,
    image: '/images/care/care_doctor_consultation.jpg',
    tag: 'Live OPD Queue',
    tagColor: 'bg-emerald-500/30 text-emerald-300 border-emerald-400/40',
    title: 'Consult Verified Specialists',
    subtitle: 'Book verified OPD & video consultation tokens',
    ctaText: 'Book OPD Token',
    ctaLink: '#doctors-section',
    badgeIcon: Stethoscope
  },
  {
    id: 2,
    isMedicine: true,
    image: '/images/care/care_pharmacy_delivery.jpg',
    tag: '30-Min Delivery',
    tagColor: 'bg-teal-500/30 text-teal-300 border-teal-400/40',
    title: 'Medicines in 30 Mins',
    subtitle: 'From licensed neighborhood pharmacies',
    ctaText: 'Order Medicines',
    ctaLink: '/care/order-medicines',
    badgeIcon: Pill
  },
  {
    id: 3,
    isMedicine: true,
    image: '/images/care/care_abstract_medicine.jpg',
    tag: '100% Genuine',
    tagColor: 'bg-emerald-500/30 text-emerald-300 border-emerald-400/40',
    title: 'Prescription Vault',
    subtitle: 'Batch verified & bill guarantee',
    ctaText: 'Upload Rx',
    ctaLink: '/care/order-medicines',
    badgeIcon: Sparkles
  },
  {
    id: 4,
    image: '/images/care/care_medicine_express.jpg',
    tag: 'Digital Care',
    tagColor: 'bg-cyan-500/30 text-cyan-300 border-cyan-400/40',
    title: 'Instant e-Prescriptions',
    subtitle: 'Live queue tracking & digital Rx vault',
    ctaText: 'My Tokens',
    ctaLink: '/care/my-appointments',
    badgeIcon: Activity
  }
]

import { CARE_MEDICINES_ENABLED } from '../../config/careConfig'

const SLIDES = CARE_MEDICINES_ENABLED ? ALL_SLIDES : ALL_SLIDES.filter((s) => !s.isMedicine)

export default function CareHeroSlider() {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const navigate = useNavigate()

  const nextSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % SLIDES.length)
  }, [])

  const prevSlide = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)
  }, [])

  // Auto-advance timer (every 4.5 seconds when not hovered)
  useEffect(() => {
    if (isPaused) return
    const timer = setInterval(() => {
      nextSlide()
    }, 4500)
    return () => clearInterval(timer)
  }, [nextSlide, isPaused])

  const currentSlide = SLIDES[currentIndex]
  const BadgeIcon = currentSlide.badgeIcon

  const handleCtaClick = (slide) => {
    if (slide.ctaLink === '#doctors-section') {
      const el = document.getElementById('doctors-section')
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' })
        return
      }
    }
    navigate(slide.ctaLink)
  }

  return (
    <div 
      className="relative w-full rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-gray-200/90 dark:border-white/10 bg-slate-900 group select-none"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      {/* Responsive Aspect Ratio Container */}
      <div className="relative aspect-[16/11] xs:aspect-[16/10] sm:aspect-[16/9] w-full overflow-hidden">
        
        {/* Animated Background Slides */}
        <AnimatePresence mode="wait">
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, scale: 1.05 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="absolute inset-0 w-full h-full"
          >
            <img 
              src={currentSlide.image} 
              alt={currentSlide.title}
              className="w-full h-full object-cover object-center"
            />
            {/* Rich gradient overlay for 100% clear text visibility */}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/50 to-black/25 pointer-events-none" />
          </motion.div>
        </AnimatePresence>

        {/* Top Tag Pill */}
        <div className="absolute top-2.5 left-2.5 sm:top-4 sm:left-4 z-20 flex items-center gap-2 max-w-[65%]">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] sm:text-xs font-display font-black uppercase tracking-wider backdrop-blur-md border ${currentSlide.tagColor} shadow-sm`}>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            <BadgeIcon size={12} className="shrink-0" />
            <span className="truncate">{currentSlide.tag}</span>
          </span>
        </div>

        {/* Slide Counter on Top Right */}
        <div className="absolute top-2.5 right-2.5 sm:top-4 sm:right-4 z-20 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-[10px] font-mono font-bold text-white/90 border border-white/15 shrink-0">
          0{currentIndex + 1} / 0{SLIDES.length}
        </div>

        {/* Clean, High-Contrast Overlay Content at Bottom of Slide */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 sm:p-5 text-left">
          <AnimatePresence mode="wait">
            <motion.div
              key={currentSlide.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3 }}
              className="space-y-1.5"
            >
              <h3 className="text-lg xs:text-xl sm:text-2xl font-display font-black text-white leading-snug drop-shadow-md">
                {currentSlide.title}
              </h3>
              
              <p className="text-xs sm:text-sm text-slate-200 font-sans font-medium drop-shadow-sm">
                {currentSlide.subtitle}
              </p>

              <div className="pt-1.5 flex items-center justify-between gap-3">
                <button
                  onClick={() => handleCtaClick(currentSlide)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-display font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-lg shadow-emerald-950/50 transition-all active:scale-95 cursor-pointer"
                >
                  <span>{currentSlide.ctaText}</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Navigation Arrows (Visible on Group Hover) */}
        <button
          onClick={prevSlide}
          aria-label="Previous Slide"
          className="absolute left-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center border border-white/20 opacity-0 group-hover:opacity-100 transition-all active:scale-90 cursor-pointer"
        >
          <ChevronLeft size={18} />
        </button>

        <button
          onClick={nextSlide}
          aria-label="Next Slide"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 z-30 w-8 h-8 rounded-full bg-black/50 hover:bg-black/80 backdrop-blur-md text-white flex items-center justify-center border border-white/20 opacity-0 group-hover:opacity-100 transition-all active:scale-90 cursor-pointer"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Bottom Progress Navigation Bar */}
      <div className="bg-[#0c1015] px-4 py-2.5 sm:py-3 border-t border-white/10 flex items-center justify-between gap-2 overflow-hidden">
        
        {/* Pagination Dots */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {SLIDES.map((slide, idx) => {
            const isActive = idx === currentIndex
            return (
              <button
                key={slide.id}
                onClick={() => setCurrentIndex(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`transition-all duration-300 rounded-full h-1.5 cursor-pointer ${
                  isActive 
                    ? 'w-6 sm:w-7 bg-emerald-500 shadow-xs shadow-emerald-500' 
                    : 'w-1.5 sm:w-2 bg-white/25 hover:bg-white/40'
                }`}
              />
            )
          })}
        </div>

        {/* Quick Info text */}
        <span className="text-[10px] font-sans text-slate-400 truncate">
          Auto-sliding • Hover to pause
        </span>
      </div>
    </div>
  )
}
