import React, { useState } from 'react';
import { Package, User } from 'lucide-react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackType?: 'courier' | 'hero';
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackType = 'courier',
  fallbackLabel,
}: ResilientImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 text-slate-500 select-none ${className}`}
      >
        {fallbackType === 'courier' ? (
          <User className="w-8 h-8 text-teal-700 mb-1" />
        ) : (
          <Package className="w-10 h-10 text-teal-700 mb-2" />
        )}
        {fallbackLabel && (
          <span className="text-xs font-medium text-slate-600 px-2 text-center truncate max-w-full">
            {fallbackLabel}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={className}
    />
  );
}
