import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Search } from 'lucide-react'

/**
 * Custom styled dropdown selector for Doctor Portal forms, replacing native OS
 * `<select>` popups with an accessible, dark/light-aware popover menu.
 */
export default function PortalSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select an option',
  searchable = false,
  searchPlaceholder = 'Search...',
  disabled = false,
  className = '',
  buttonClassName = ''
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const containerRef = useRef(null)
  const searchInputRef = useRef(null)

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) || null,
    [options, value]
  )

  const filteredOptions = useMemo(() => {
    if (!searchable || !searchQuery.trim()) return options
    const q = searchQuery.trim().toLowerCase()
    return options.filter(
      (opt) =>
        String(opt.label || '').toLowerCase().includes(q) ||
        String(opt.description || '').toLowerCase().includes(q)
    )
  }, [options, searchable, searchQuery])

  useEffect(() => {
    if (!isOpen) return undefined

    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false)
      }
    }

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handleOutsideClick)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  useEffect(() => {
    if (isOpen && searchable) {
      setTimeout(() => searchInputRef.current?.focus(), 30)
    } else if (!isOpen && searchQuery) {
      setSearchQuery('')
    }
  }, [isOpen, searchable, searchQuery])

  const handleSelect = (optionValue) => {
    onChange?.(optionValue)
    setIsOpen(false)
  }

  const SelectedIcon = selectedOption?.icon

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => !disabled && setIsOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left text-sm font-semibold border transition-all duration-150 outline-none ${
          disabled
            ? 'opacity-60 cursor-not-allowed bg-gray-100 dark:bg-white/5 border-gray-200 dark:border-white/10 text-gray-500'
            : isOpen
              ? 'bg-white dark:bg-[#1a1d24] border-emerald-500 ring-4 ring-emerald-500/15 text-gray-900 dark:text-white shadow-sm'
              : 'bg-gray-50 dark:bg-white/5 hover:bg-white dark:hover:bg-white/[0.08] border-gray-200 dark:border-white/10 hover:border-gray-300 dark:hover:border-white/20 text-gray-900 dark:text-white'
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {SelectedIcon && (
            <span className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <SelectedIcon className="w-4 h-4" />
            </span>
          )}
          <span className="truncate">
            {selectedOption ? selectedOption.label : (
              <span className="text-gray-400 dark:text-gray-500 font-normal">{placeholder}</span>
            )}
          </span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-gray-400 dark:text-gray-500 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-emerald-500' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-2 z-40 rounded-2xl bg-white dark:bg-[#181b22] border border-gray-200/90 dark:border-white/10 shadow-2xl shadow-black/10 dark:shadow-black/50 overflow-hidden animate-in fade-in zoom-in-95 duration-150"
        >
          {searchable && (
            <div className="p-2 border-b border-gray-100 dark:border-white/10 bg-gray-50/70 dark:bg-white/[0.03]">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  className="w-full pl-8 pr-3 py-2 text-xs font-medium rounded-xl bg-white dark:bg-[#111318] border border-gray-200 dark:border-white/10 text-gray-900 dark:text-white placeholder:text-gray-400 outline-none focus:border-emerald-500"
                />
              </div>
            </div>
          )}

          <div className="p-1.5 max-h-64 overflow-y-auto space-y-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-gray-500 dark:text-gray-400">
                No matching options found.
              </div>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = option.value === value
                const OptionIcon = option.icon

                return (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(option.value)}
                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition-all ${
                      isSelected
                        ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100/80 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {OptionIcon && (
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isSelected
                              ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/30'
                              : 'bg-gray-100 dark:bg-white/5 text-gray-500 dark:text-gray-400'
                          }`}
                        >
                          <OptionIcon className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold leading-snug truncate">
                          {option.label}
                        </p>
                        {option.description && (
                          <p
                            className={`text-xs leading-snug mt-0.5 ${
                              isSelected
                                ? 'text-emerald-600/85 dark:text-emerald-300/80'
                                : 'text-gray-500 dark:text-gray-400'
                            }`}
                          >
                            {option.description}
                          </p>
                        )}
                      </div>
                    </div>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-emerald-500 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
