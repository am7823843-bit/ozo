import React, { useState, useMemo, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Search, X, Check } from 'lucide-react'
import { CARE_SPECIALTIES } from '../../utils/careIcons'

const STREAM_TABS = [
  'All',
  'Primary',
  'Specialists',
  'Surgery',
  'Ayurveda',
  'Homeopathy & AYUSH',
  'Rehab & Allied'
]

export default function DoctorSpecialtyModal({
  isOpen,
  onClose,
  selectedSlug,
  onSelect
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('All')
  const searchInputRef = useRef(null)

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
      const timer = setTimeout(() => searchInputRef.current?.focus(), 80)
      return () => {
        clearTimeout(timer)
        document.body.style.overflow = ''
      }
    }
    document.body.style.overflow = ''
    setSearchQuery('')
    setActiveCategory('All')
  }, [isOpen])

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  const filteredSpecialties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return CARE_SPECIALTIES.filter((s) => {
      if (activeCategory !== 'All' && s.category !== activeCategory) return false
      if (!q) return true
      return (
        s.title?.toLowerCase().includes(q) ||
        s.subtitle?.toLowerCase().includes(q) ||
        s.badge?.toLowerCase().includes(q) ||
        s.slug?.toLowerCase().includes(q) ||
        s.category?.toLowerCase().includes(q) ||
        s.aliases?.some((a) => a.toLowerCase().includes(q))
      )
    })
  }, [searchQuery, activeCategory])

  if (!isOpen) return null

  const modalContent = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-sm animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-white dark:bg-[#141416] border border-gray-200/80 dark:border-white/10 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[86vh] animate-scaleIn"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimal Matte Header */}
        <div className="px-5 py-4 border-b border-gray-100 dark:border-white/[0.07] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h3 className="text-base sm:text-lg font-black text-gray-900 dark:text-white font-display tracking-tight">
              Medical Specialty
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-500/20">
              {filteredSpecialties.length}
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-white/[0.06] dark:hover:bg-white/10 text-gray-500 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Stream Filters */}
        <div className="px-5 py-3 bg-gray-50/70 dark:bg-white/[0.02] border-b border-gray-100 dark:border-white/[0.07] space-y-2.5">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search specialty, Ayurveda, Homeopathy, BAMS, BHMS..."
              className="w-full bg-white dark:bg-[#1a1a1d] border border-gray-200/90 dark:border-white/10 rounded-xl py-2.5 pl-10 pr-8 text-sm text-gray-900 dark:text-white placeholder:text-gray-400 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 p-1 cursor-pointer"
                title="Clear"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {STREAM_TABS.map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveCategory(tab)}
                className={`px-3 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border cursor-pointer ${
                  activeCategory === tab
                    ? 'bg-emerald-600 text-white border-emerald-600'
                    : 'bg-white dark:bg-white/[0.04] text-gray-600 dark:text-gray-300 border-gray-200/80 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Minimal 2-Column Specialty Grid (No Explanations) */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {filteredSpecialties.length === 0 ? (
            <div className="py-10 text-center space-y-2.5">
              <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
                No match found
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setActiveCategory('All')
                }}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold text-xs cursor-pointer"
              >
                Reset
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {filteredSpecialties.map((specialty) => {
                const isSelected = selectedSlug === specialty.slug
                return (
                  <button
                    key={specialty.slug}
                    type="button"
                    onClick={() => {
                      onSelect(specialty.slug)
                      onClose()
                    }}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl transition-all border flex items-center justify-between gap-2.5 cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/90 dark:bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-white'
                        : 'bg-gray-50/70 hover:bg-gray-100/80 dark:bg-white/[0.03] dark:hover:bg-white/[0.06] border-gray-200/80 dark:border-white/[0.07]'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-sm text-gray-900 dark:text-white block truncate">
                        {specialty.title}
                      </span>
                      <span className="text-[11px] font-semibold text-gray-500 dark:text-gray-400 block truncate">
                        {specialty.subtitle}
                      </span>
                    </div>

                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )

  return createPortal(modalContent, document.body)
}
