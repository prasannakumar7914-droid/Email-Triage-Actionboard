import React from 'react';
import { Bug, CircleDollarSign, HelpCircle, ShieldBan } from 'lucide-react';
import type { EmailCategory } from '../../shared/types.ts';

interface CategoryIconProps {
  category: EmailCategory;
  className?: string;
}

export function CategoryIcon({ category, className = 'w-3.5 h-3.5' }: CategoryIconProps) {
  switch (category) {
    case 'BUG REPORT':
      return <Bug className={`${className} text-red-600 dark:text-red-400 shrink-0`} />;
    case 'REFUND REQUEST':
      return (
        <CircleDollarSign className={`${className} text-orange-600 dark:text-orange-400 shrink-0`} />
      );
    case 'GENERAL INQUIRY':
      return <HelpCircle className={`${className} text-blue-600 dark:text-blue-400 shrink-0`} />;
    case 'SPAM':
      return <ShieldBan className={`${className} text-slate-500 dark:text-slate-400 shrink-0`} />;
  }
}
