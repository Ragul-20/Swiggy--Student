import React, { useState } from 'react';
import { Coffee, Flame, Pizza, Sandwich, Soup, Utensils, Drumstick } from 'lucide-react';
import type { MenuItem } from '../types/swiggy.ts';

interface DishVisualProps {
  item: Pick<MenuItem, 'name' | 'category' | 'imageUrl' | 'isVeg'>;
  className?: string;
}

const CATEGORY_PALETTE: Record<string, { bg: string; accent: string }> = {
  Biryani: { bg: 'from-[#FFF0E8] to-[#FFE0CE]', accent: '#E9440A' },
  'Dosa & Idli': { bg: 'from-[#FFF8E6] to-[#FDE7B2]', accent: '#B45309' },
  'Parotta & Meals': { bg: 'from-[#F4F9F4] to-[#DCFCE7]', accent: '#15803D' },
  'Fried Rice & Noodles': { bg: 'from-[#FFF2EC] to-[#FFD8C7]', accent: '#DC2626' },
  'Burgers & Sandwiches': { bg: 'from-[#FEF3C7] to-[#FDE68A]', accent: '#B45309' },
  Pizza: { bg: 'from-[#FFF1F2] to-[#FFE4E6]', accent: '#E11D48' },
  Momos: { bg: 'from-[#FFF0E8] to-[#FED7AA]', accent: '#EA580C' },
  'Snacks & Combos': { bg: 'from-[#F3F4F6] to-[#E5E7EB]', accent: '#374151' },
  'Juices & Beverages': { bg: 'from-[#ECFDF5] to-[#D1FAE5]', accent: '#047857' },
};

function CategoryIcon({ category, color }: { category: string; color: string }) {
  const props = { size: 34, strokeWidth: 1.75, style: { color } };
  switch (category) {
    case 'Biryani':
      return <Flame {...props} />;
    case 'Dosa & Idli':
      return <Soup {...props} />;
    case 'Pizza':
      return <Pizza {...props} />;
    case 'Burgers & Sandwiches':
      return <Sandwich {...props} />;
    case 'Juices & Beverages':
      return <Coffee {...props} />;
    case 'Momos':
      return <Drumstick {...props} />;
    default:
      return <Utensils {...props} />;
  }
}

export const DishVisual: React.FC<DishVisualProps> = ({ item, className = 'h-40 w-full' }) => {
  const [imgError, setImgError] = useState(false);
  const palette = CATEGORY_PALETTE[item.category] || { bg: 'from-[#FFF0E8] to-[#FFE4D6]', accent: '#FC4C02' };

  if (item.imageUrl && !imgError) {
    return (
      <div className={`relative overflow-hidden bg-[#FFF0E8] ${className}`}>
        <img
          src={item.imageUrl}
          alt={item.name}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${palette.bg} flex flex-col items-center justify-center p-4 text-center ${className}`}
    >
      <div className="w-14 h-14 rounded-2xl bg-white/85 shadow-sm flex items-center justify-center mb-2">
        <CategoryIcon category={item.category} color={palette.accent} />
      </div>
      <span className="text-[11px] font-semibold tracking-wide text-[#242424]/70 line-clamp-1">
        {item.category}
      </span>
    </div>
  );
};
