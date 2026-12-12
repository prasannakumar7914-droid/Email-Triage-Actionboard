import React, { useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  initials: string;
  variant?: 'persona' | 'header' | 'preview';
  personaId?: string;
  className?: string;
}

/**
 * Editorial illustrated portrait fallback for the primary engineering archetype
 * when no raster photo URL is provided, paired with automatic initials fallback
 * for any broken or missing image.
 */
function FelixPortraitSvg({ title }: { title: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className="w-full h-full object-cover"
      role="img"
      aria-label={title}
    >
      <defs>
        <linearGradient id="felixBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#dbeafe" />
          <stop offset="100%" stopColor="#bfdbfe" />
        </linearGradient>
        <linearGradient id="felixShirt" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e3a8a" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
      </defs>
      <rect width="120" height="120" fill="url(#felixBg)" />
      {/* Shoulders / sweater */}
      <path d="M18 122 C20 94 38 84 60 84 C82 84 100 94 102 122 Z" fill="url(#felixShirt)" />
      {/* Crewneck collar */}
      <path d="M46 86 Q60 96 74 86" fill="none" stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" opacity="0.45" />
      {/* Neck */}
      <rect x="51" y="72" width="18" height="16" rx="7" fill="#e6b89c" />
      {/* Ears */}
      <circle cx="37" cy="54" r="6" fill="#e6b89c" />
      <circle cx="83" cy="54" r="6" fill="#e6b89c" />
      {/* Head */}
      <rect x="38" y="28" width="44" height="50" rx="21" fill="#f1c7ad" />
      {/* Hair */}
      <path
        d="M37 46 C36 28 46 21 61 21 C76 21 84 29 83 46 C79 37 73 33 61 33 C49 33 43 37 37 46 Z"
        fill="#1e293b"
      />
      <path d="M40 35 C47 26 67 24 79 33 C71 29 53 29 40 35 Z" fill="#334155" />
      {/* Eyebrows */}
      <path d="M46 47 Q51 45 55 47" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M65 47 Q69 45 74 47" stroke="#1e293b" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      {/* Eyes */}
      <circle cx="51" cy="53" r="2.4" fill="#111827" />
      <circle cx="69" cy="53" r="2.4" fill="#111827" />
      {/* Subtle glasses */}
      <rect x="43" y="48.5" width="15" height="10" rx="3.5" fill="none" stroke="#1e293b" strokeWidth="1.6" />
      <rect x="62" y="48.5" width="15" height="10" rx="3.5" fill="none" stroke="#1e293b" strokeWidth="1.6" />
      <line x1="58" y1="53" x2="62" y2="53" stroke="#1e293b" strokeWidth="1.6" />
      {/* Smile */}
      <path d="M53 66 Q60 71 67 66" stroke="#9a5b44" strokeWidth="2.2" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  initials,
  variant = 'persona',
  personaId,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);

  const shapeClasses =
    variant === 'header'
      ? 'w-8 h-8 rounded-full text-xs'
      : variant === 'preview'
        ? 'w-12 h-12 rounded-xl text-sm border-2 border-white/80'
        : 'w-20 h-20 rounded-xl border-4 border-white text-xl shadow-sm';

  const showFelixIllustration = !src && personaId === 'fast-track-felix';

  if (showFelixIllustration) {
    return (
      <div
        className={`relative overflow-hidden bg-blue-100 shrink-0 select-none ${shapeClasses} ${className}`}
      >
        <FelixPortraitSvg title={`${name} portrait`} />
      </div>
    );
  }

  if (!src || imgError) {
    return (
      <div
        className={`relative overflow-hidden bg-[#1d4ed8] text-white font-semibold flex items-center justify-center shrink-0 select-none ${shapeClasses} ${className}`}
        aria-label={name}
      >
        {initials}
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#f4f5f7] shrink-0 select-none ${shapeClasses} ${className}`}
    >
      <img
        src={src}
        alt={`${name} portrait`}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
