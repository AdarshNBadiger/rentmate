export function formatINR(amount) {
  const num = Number(amount || 0);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(isoStr) {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getTodayISO(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function statusBadgeClass(status) {
  const map = {
    confirmed: 'bg-brand-primaryPale text-brand-primary border-brand-border',
    active: 'bg-brand-accentPale text-brand-accent border-brand-border',
    completed: 'bg-brand-surfaceHover text-textSecondary border-brand-border',
    pending: 'bg-amber-100 text-amber-800 border-amber-200',
    cancelled: 'bg-brand-errorPale text-brand-error border-brand-border',
    paid: 'bg-brand-accentPale text-brand-accent border-brand-border',
    captured: 'bg-brand-accentPale text-brand-accent border-brand-border',
    unpaid: 'bg-amber-100 text-amber-800 border-amber-200',
    success: 'bg-brand-accentPale text-brand-accent border-brand-border',
    failure: 'bg-amber-100 text-amber-800 border-amber-200',
    blocked: 'bg-brand-errorPale text-brand-error border-brand-border',
  };
  return map[status] || 'bg-brand-surfaceHover text-textSecondary border-brand-border';
}
