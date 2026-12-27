import { useState } from 'react';
import {
  Droplets,
  Egg,
  Flame,
  Home,
  Package,
  ShoppingBasket,
  Wheat,
} from 'lucide-react';

interface ProductVisualProps {
  imageUrl?: string;
  name: string;
  categoryName: string;
  categorySlug?: string;
  unit?: string;
  className?: string;
  compact?: boolean;
}

function getCategoryAccent(slug: string): {
  bg: string;
  iconColor: string;
  Icon: typeof Package;
} {
  switch (slug) {
    case 'beras':
      return { bg: 'bg-[#ECEEE7]', iconColor: 'text-[#4D5A3D]', Icon: Wheat };
    case 'minyak':
      return { bg: 'bg-[#F3EFE2]', iconColor: 'text-[#8C6A1D]', Icon: Droplets };
    case 'gula':
      return { bg: 'bg-[#F2EFEA]', iconColor: 'text-[#6D5E4C]', Icon: ShoppingBasket };
    case 'telur':
      return { bg: 'bg-[#F1ECE6]', iconColor: 'text-[#825B3E]', Icon: Egg };
    case 'tepung':
      return { bg: 'bg-[#EFECE8]', iconColor: 'text-[#5E564C]', Icon: Package };
    case 'mi-instan':
      return { bg: 'bg-[#EFECE2]', iconColor: 'text-[#8E5B1E]', Icon: Flame };
    case 'garam-bumbu':
      return { bg: 'bg-[#EDF0EA]', iconColor: 'text-[#395747]', Icon: ShoppingBasket };
    case 'kebutuhan-rumah':
      return { bg: 'bg-[#E9EFEF]', iconColor: 'text-[#2D5859]', Icon: Home };
    default:
      return { bg: 'bg-[#ECF0ED]', iconColor: 'text-[#184E3B]', Icon: Package };
  }
}

export function ProductVisual({
  imageUrl,
  name,
  categoryName,
  categorySlug = '',
  unit,
  className = '',
  compact = false,
}: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const showImage = Boolean(imageUrl) && !failed;
  const { bg, iconColor, Icon } = getCategoryAccent(categorySlug);

  if (showImage) {
    return (
      <div className={`relative overflow-hidden bg-[#ECEFED] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex flex-col items-center justify-center overflow-hidden ${bg} ${className}`}
      aria-label={`${categoryName}: ${name}`}
    >
      <div className="flex flex-col items-center text-center px-3">
        <div
          className={`flex items-center justify-center rounded-xl bg-white/75 border border-black/5 ${
            compact ? 'h-9 w-9' : 'h-12 w-12 mb-3'
          }`}
        >
          <Icon className={`${compact ? 'h-4 w-4' : 'h-6 w-6'} ${iconColor}`} strokeWidth={1.7} />
        </div>
        {!compact && (
          <>
            <span className="text-[11px] font-medium tracking-wide text-[#55635C]">
              {categoryName}
            </span>
            {unit && (
              <span className="mt-1 text-xs font-mono tabular-nums text-[#2A3A33]">
                {unit}
              </span>
            )}
          </>
        )}
      </div>
    </div>
  );
}
