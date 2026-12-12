import React, { useEffect, useState } from 'react';
import { computeLiveCountdown } from '../utils/formatters';

export default function SLACountdown({ slaDeadline, slaStatus, status }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (status === 'RESOLVED') return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [status]);

  const { text, isOverdue } = computeLiveCountdown(slaDeadline, status, nowMs);

  let dotColor = 'bg-emerald-500';
  let textColor = 'text-emerald-700';
  if (status === 'RESOLVED') {
    dotColor = 'bg-slate-400';
    textColor = 'text-slate-500';
  } else if (isOverdue || slaStatus === 'Overdue') {
    dotColor = 'bg-rose-500 animate-pulse';
    textColor = 'text-rose-700 font-semibold';
  } else if (slaStatus === 'Approaching Deadline') {
    dotColor = 'bg-amber-500';
    textColor = 'text-amber-700 font-medium';
  }

  return (
    <div className={`inline-flex items-center gap-1.5 text-xs ${textColor}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
      <span>{text}</span>
    </div>
  );
}
