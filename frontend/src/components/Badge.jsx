import React from 'react';

const URGENCY_STYLES = {
  CRITICAL: 'bg-rose-50 text-rose-700 border-rose-200 ring-1 ring-rose-500/10',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

const CATEGORY_STYLES = {
  'BUG REPORT': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'REFUND REQUEST': 'bg-cyan-50 text-cyan-700 border-cyan-200',
  'GENERAL INQUIRY': 'bg-slate-100 text-slate-700 border-slate-200',
  SPAM: 'bg-zinc-100 text-zinc-500 border-zinc-200',
};

const SENTIMENT_STYLES = {
  Positive: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Negative: 'bg-rose-50 text-rose-700 border-rose-200',
  Neutral: 'bg-slate-100 text-slate-600 border-slate-200',
};

const SLA_STYLES = {
  'Within SLA': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Approaching Deadline': 'bg-amber-50 text-amber-700 border-amber-300',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-300 font-semibold',
  Resolved: 'bg-slate-100 text-slate-600 border-slate-200',
};

const STATUS_STYLES = {
  NEW: 'bg-sky-50 text-sky-700 border-sky-200',
  'DRAFT READY': 'bg-violet-50 text-violet-700 border-violet-200',
  'TICKET CREATED': 'bg-blue-50 text-blue-700 border-blue-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

function BaseBadge({ label, styleMap }) {
  const cls = styleMap[label] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}>
      {label}
    </span>
  );
}

export const UrgencyBadge = ({ value }) => <BaseBadge label={value} styleMap={URGENCY_STYLES} />;
export const CategoryBadge = ({ value }) => <BaseBadge label={value} styleMap={CATEGORY_STYLES} />;
export const SentimentBadge = ({ value }) => <BaseBadge label={value} styleMap={SENTIMENT_STYLES} />;
export const SLABadge = ({ value }) => <BaseBadge label={value} styleMap={SLA_STYLES} />;
export const StatusBadge = ({ value }) => <BaseBadge label={value} styleMap={STATUS_STYLES} />;
