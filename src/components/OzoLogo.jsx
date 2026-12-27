import React from 'react';
import { Stethoscope } from 'lucide-react';

/**
 * Reusable branding component for OZO (Mart, Services, Care).
 * Supports rendering the logo image, the text, or both with uniform styling and high-contrast filters.
 */
export default function OzoLogo({
  mode = 'both', // 'both' | 'logo' | 'text'
  size = 'md',   // 'sm' | 'md' | 'lg' | 'xl' | 'splash'
  verticalMode = 'mart', // 'mart' | 'services' | 'care'
  admin = false, // renders 'Admin' suffix next to mart
  subText = '',  // optional subtitle text
  subTextClassName = '',
  centered = false,
  className = '',
  imgClassName = '',
  textClassName = '',
}) {
  // Logo image dimensions mapping
  const imgSizes = {
    sm: 'w-[36px] h-[36px] xs:w-[42px] xs:h-[42px] lg:w-[46px] lg:h-[46px]',
    md: 'w-[52px] h-[52px]',
    lg: 'w-[72px] h-[72px]',
    xl: 'w-[110px] h-[110px]',
    splash: 'w-[90px] h-[90px] xs:w-[110px] xs:h-[110px] sm:w-[140px] sm:h-[140px] md:w-[180px] md:h-[180px]',
  };

  // Brand title font size mapping
  const textSizes = {
    sm: 'text-lg xs:text-xl lg:text-2xl',
    md: 'text-xl md:text-2xl',
    lg: 'text-2xl',
    xl: 'text-3xl',
    splash: 'text-2xl xs:text-3xl sm:text-4xl md:text-5xl',
  };

  // Care stethoscope badge size mapping
  const careBadgeSizes = {
    sm: { box: 'w-9 h-9 xs:w-10 xs:h-10 rounded-xl', icon: 'w-5 h-5' },
    md: { box: 'w-11 h-11 rounded-xl', icon: 'w-6 h-6' },
    lg: { box: 'w-16 h-16 rounded-2xl', icon: 'w-8 h-8' },
    xl: { box: 'w-24 h-24 rounded-3xl', icon: 'w-11 h-11' },
    splash: { box: 'w-24 h-24 sm:w-32 sm:h-32 rounded-3xl', icon: 'w-12 h-12 sm:w-16 sm:h-16' },
  };

  const selectedImgSize = imgSizes[size] || size;
  const selectedTextSize = textSizes[size] || 'text-xl';
  const selectedCareBadge = careBadgeSizes[size] || careBadgeSizes.md;

  const renderLogo = () => {
    if (verticalMode === 'care') {
      return (
        <div
          className={`${selectedCareBadge.box} bg-gradient-to-br from-emerald-500 to-teal-600 shadow-lg shadow-emerald-500/20 border border-emerald-400/30 flex items-center justify-center flex-shrink-0 ${imgClassName}`}
          aria-label="OzoSarthi Logo"
        >
          <Stethoscope className={`${selectedCareBadge.icon} text-white`} />
        </div>
      );
    }

    return (
      <div 
        className={`${selectedImgSize} flex items-center justify-center flex-shrink-0 ${imgClassName}`}
      >
        <img
          src="/images/logo_transparent.png"
          alt="OZO Logo"
          className="w-full h-full object-contain flex-shrink-0"
          style={{
            filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.12))"
          }}
        />
      </div>
    );
  };

  const renderText = () => {
    return (
      <div className={`flex flex-col ${centered ? 'items-center' : 'items-start'} leading-none`}>
        <span className={`${selectedTextSize} font-display font-black tracking-tighter notranslate flex items-baseline gap-0.5 ${textClassName}`} translate="no">
          <span className={verticalMode === 'care' ? 'text-emerald-600 dark:text-emerald-400' : 'text-gradient'}>OZO</span>
          {verticalMode === 'care' ? (
            <span 
              style={{ fontFamily: "'Dancing Script', cursive" }} 
              className="text-teal-600 dark:text-teal-300 font-bold text-[0.95em] tracking-wide normal-case translate-y-[-1px] select-none"
            >
              sarthi
            </span>
          ) : verticalMode === 'services' ? (
            <span 
              style={{ fontFamily: "'Dancing Script', cursive" }} 
              className="text-sky-500 dark:text-sky-400 font-bold text-[0.95em] tracking-wide normal-case translate-y-[-1px] select-none"
            >
              services
            </span>
          ) : (
            <span 
              style={{ fontFamily: "'Dancing Script', cursive" }} 
              className="text-amber-600 dark:text-yellow-400 font-bold text-[0.95em] tracking-wide normal-case translate-y-[-1px] select-none"
            >
              mart
            </span>
          )}
          {admin && (
            <span className="text-gray-500 dark:text-gray-400 font-semibold text-[0.75em] tracking-normal ml-1">
              Admin
            </span>
          )}
        </span>
        {subText && (
          <span className={`text-[8px] md:text-[9px] font-black text-gray-500 dark:text-gray-400 tracking-wider uppercase leading-none mt-1 ${subTextClassName}`}>
            {subText}
          </span>
        )}
      </div>
    );
  };

  if (mode === 'logo') {
    return renderLogo();
  }

  if (mode === 'text') {
    return renderText();
  }

  return (
    <div className={`flex ${centered ? 'flex-col items-center justify-center' : 'items-center gap-2.5'} ${className}`}>
      {renderLogo()}
      {renderText()}
    </div>
  );
}
