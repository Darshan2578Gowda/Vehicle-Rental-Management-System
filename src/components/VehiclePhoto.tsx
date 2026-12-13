import { useEffect, useState } from 'react';
import { sanitizeImageSrc } from '../domain/dates';

interface VehiclePhotoProps {
  src: string;
  alt: string;
  label: string;
  className?: string;
}

export function VehiclePhoto({ src, alt, label, className = '' }: VehiclePhotoProps) {
  const safeSrc = sanitizeImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-[#182025] text-[#8A98A2] p-4 text-center select-none ${className}`}
      >
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          aria-hidden="true"
          className="mb-1.5 opacity-70"
        >
          <path d="M5 17h14M6 17l1.5-5h9L18 17" />
          <path d="M4 13l1.2-3.5A2 2 0 0 1 7.1 8h9.8a2 2 0 0 1 1.9 1.5L20 13" />
          <circle cx="7.5" cy="17" r="1.5" />
          <circle cx="16.5" cy="17" r="1.5" />
        </svg>
        <span className="text-[12px] font-medium truncate max-w-[20ch]">{label}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
