import React from 'react';
import { BadgeDollarSign, Bug, HelpCircle, ShieldBan } from 'lucide-react';
import type { EmailCategory } from '../../shared/types.ts';

interface CategoryIconProps {
  category: EmailCategory;
  className?: string;
}

export function CategoryIcon({ category, className = 'w-3.5 h-3.5' }: CategoryIconProps) {
  switch (category) {
    case 'BUG REPORT':
      return <Bug className={`${className} text-red-400 shrink-0`} aria-hidden="true" />;
    case 'REFUND REQUEST':
      return (
        <BadgeDollarSign className={`${className} text-amber-400 shrink-0`} aria-hidden="true" />
      );
    case 'GENERAL INQUIRY':
      return <HelpCircle className={`${className} text-sky-400 shrink-0`} aria-hidden="true" />;
    case 'SPAM':
      return <ShieldBan className={`${className} text-gray-500 shrink-0`} aria-hidden="true" />;
  }
}
