import React from 'react'

const COLOR_STYLES = {
  emerald: 'bg-emerald-600 shadow-emerald-600/25',
  teal: 'bg-teal-600 shadow-teal-600/25',
  sky: 'bg-sky-600 shadow-sky-600/25',
  purple: 'bg-purple-600 shadow-purple-600/25'
}

/**
 * Reusable accessible sliding toggle switch button for boolean settings.
 */
export default function ToggleSwitch({
  checked = false,
  onChange,
  disabled = false,
  color = 'teal',
  size = 'md',
  label,
  ariaLabel
}) {
  const activeBg = COLOR_STYLES[color] || COLOR_STYLES.teal
  const trackSize = size === 'sm' ? 'w-9 h-5' : 'w-11 h-6'
  const thumbSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4'
  const thumbTranslate = size === 'sm'
    ? (checked ? 'translate-x-4' : 'translate-x-0.5')
    : (checked ? 'translate-x-5' : 'translate-x-0.5')

  return (
    <button
      type="button"
      role="switch"
      aria-checked={Boolean(checked)}
      aria-label={ariaLabel || label || 'Toggle setting'}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation()
        if (!disabled && onChange) onChange(!checked)
      }}
      className={`inline-flex items-center gap-2 shrink-0 select-none ${
        disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
      }`}
    >
      <span
        className={`relative inline-flex items-center rounded-full transition-all duration-200 shadow-inner ${trackSize} ${
          checked
            ? `${activeBg} shadow-sm`
            : 'bg-gray-300 dark:bg-white/15'
        }`}
      >
        <span
          className={`inline-block rounded-full bg-white shadow-sm transform transition-transform duration-200 ${thumbSize} ${thumbTranslate}`}
        />
      </span>
      {label && (
        <span className={`text-[11px] font-black transition-colors ${
          checked ? 'text-gray-900 dark:text-white' : 'text-gray-500 dark:text-gray-400'
        }`}>
          {label}
        </span>
      )}
    </button>
  )
}
