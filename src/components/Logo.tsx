import React from 'react';

interface LogoProps {
  size?: number;
  className?: string;
  src?: string;
  alt?: string;
  variant?: 'badge' | 'banner';
}

export const Logo: React.FC<LogoProps> = ({
  size = 34,
  className = '',
  src,
  alt = 'Zain Al Nojoom Logistics',
  variant = 'badge',
}) => {
  if (src) {
    if (variant === 'banner') {
      return (
        <div
          className={`flex items-center justify-center rounded-lg bg-white px-2.5 py-1.5 shadow-sm ${className}`}
        >
          <img
            src={src}
            alt={alt}
            className="w-full max-h-20 object-contain"
          />
        </div>
      );
    }
    return (
      <img
        src={src}
        alt={alt}
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`rounded-md object-contain bg-white p-0.5 ${className}`}
      />
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="64" height="64" rx="12" fill="currentColor" fillOpacity="0.14" />
      <g transform="translate(32 27)">
        <polygon
          points="0,-16 4,-4 16,0 4,4 0,16 -4,4 -16,0 -4,-4"
          fill="#eef6fb"
        />
        <polygon
          points="0,-11 3,-3 11,0 3,3 0,11 -3,3 -11,0 -3,-3"
          fill="#6cb2ea"
          transform="rotate(45)"
        />
        <circle cx="0" cy="0" r="2.8" fill="#143042" />
      </g>
      <path
        d="M15 49H47M43 45L48 49L43 53"
        stroke="#6cb2ea"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
