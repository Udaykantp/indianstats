import React, { useState } from 'react';

export type CompanyLogoSize = 'xs' | 'sm' | 'md' | 'lg' | 'responsive';

interface CompanyLogoProps {
  size?: CompanyLogoSize;
  alt?: string;
  className?: string;
}

const SIZE_CLASSES: Record<CompanyLogoSize, string> = {
  xs: 'w-[76px] h-[34px]',
  sm: 'w-[92px] h-[40px]',
  md: 'w-[106px] h-[46px]',
  lg: 'w-[126px] h-[54px]',
  responsive: 'w-[106px] h-[46px] lg:w-[126px] lg:h-[54px]',
};

const FALLBACK_TEXT_CLASSES: Record<CompanyLogoSize, string> = {
  xs: 'text-xs',
  sm: 'text-sm',
  md: 'text-base',
  lg: 'text-lg',
  responsive: 'text-base lg:text-lg',
};

export const CompanyLogo: React.FC<CompanyLogoProps> = ({
  size = 'md',
  alt = 'Indian Stats',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (imgFailed) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 font-display font-extrabold tracking-tight text-[#0F5E59] dark:text-teal-300 whitespace-nowrap shrink-0 ${FALLBACK_TEXT_CLASSES[size]} ${className}`}
      >
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="w-6 h-6 shrink-0"
        >
          <rect width="32" height="32" rx="8" fill="#0F5E59" />
          <path
            d="M16 9L8 12.5V21.5L16 18L24 21.5V12.5L16 9Z"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M16 9V18" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span>{alt}</span>
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center justify-center overflow-hidden rounded-lg shrink-0 dark:bg-white/95 dark:px-1.5 dark:ring-1 dark:ring-white/20 ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src="/assets/aistudio/image_5280c925.png"
        alt={alt}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover object-center scale-[1.16] mix-blend-multiply dark:mix-blend-normal select-none"
        draggable={false}
      />
    </span>
  );
};
