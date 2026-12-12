export function formatDateTime(isoString) {
  if (!isoString) return 'N/A';
  // Backend stores naive UTC timestamps; normalize with trailing Z if missing
  const normalized = isoString.endsWith('Z') || isoString.includes('+') ? isoString : `${isoString}Z`;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function computeLiveCountdown(slaDeadlineIso, status, nowMs = Date.now()) {
  if (status === 'RESOLVED') {
    return { text: 'Completed', remainingSeconds: 0, isOverdue: false };
  }
  if (!slaDeadlineIso) {
    return { text: 'N/A', remainingSeconds: 0, isOverdue: false };
  }
  const normalized = slaDeadlineIso.endsWith('Z') || slaDeadlineIso.includes('+')
    ? slaDeadlineIso
    : `${slaDeadlineIso}Z`;
  const deadlineMs = new Date(normalized).getTime();
  const diffSec = Math.floor((deadlineMs - nowMs) / 1000);
  const absSec = Math.abs(diffSec);

  const days = Math.floor(absSec / 86400);
  const hours = Math.floor((absSec % 86400) / 3600);
  const mins = Math.floor((absSec % 3600) / 60);
  const secs = absSec % 60;

  let compact;
  if (days > 0) {
    compact = `${days}d ${hours}h ${mins}m`;
  } else if (hours > 0) {
    compact = `${hours}h ${mins}m ${secs}s`;
  } else {
    compact = `${mins}m ${secs}s`;
  }

  if (diffSec <= 0) {
    return {
      text: `Overdue by ${compact}`,
      remainingSeconds: diffSec,
      isOverdue: true,
    };
  }
  return {
    text: `${compact} left`,
    remainingSeconds: diffSec,
    isOverdue: false,
  };
}
