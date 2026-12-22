import { useState } from 'react';
import { Gem } from 'lucide-react';

interface JewelleryImageProps {
  src: string;
  alt: string;
  className?: string;
  objectPosition?: string;
  darkSurface?: boolean;
}

export function JewelleryImage({
  src,
  alt,
  className = '',
  objectPosition = 'object-center',
  darkSurface = false,
}: JewelleryImageProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 p-6 text-center ${
          darkSurface
            ? 'bg-[#181511] text-[#C5A059]'
            : 'bg-[#ECE6DA] text-[#8E7037]'
        } ${className}`}
        role="img"
        aria-label={alt}
      >
        <Gem className="h-7 w-7 opacity-75" strokeWidth={1.3} />
        <span className="max-w-[180px] text-xs leading-relaxed opacity-80">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`${objectPosition} object-cover transition-transform duration-500 ease-out ${className}`}
    />
  );
}
