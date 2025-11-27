import React from 'react';
import { PricingTier } from '../types';

export const formatPrice = (price: number): string => {
  // Format as "1 234,56 DA" using French locale for number formatting
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(price) + ' DA';
};

export const addImageFallback = (event: React.SyntheticEvent<HTMLImageElement, Event>) => {
  event.currentTarget.src = 'https://picsum.photos/200';
};

export const fileToBase64 = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = error => reject(error);
  });
};

export const getTierLabel = (tier: PricingTier): string => {
    switch (tier) {
        case PricingTier.WHOLESALE: return 'Demi-Gros';
        case PricingTier.VIP: return 'Gros';
        case PricingTier.RETAIL: default: return 'Détail';
    }
};

export const getTierStyle = (tier: PricingTier): string => {
    switch (tier) {
        case PricingTier.WHOLESALE: return 'bg-orange-100 text-orange-700 border-orange-200';
        case PricingTier.VIP: return 'bg-purple-100 text-purple-700 border-purple-200';
        case PricingTier.RETAIL: default: return 'bg-blue-50 text-blue-700 border-blue-200';
    }
};