const variants = {
  green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  orange: 'bg-amber-50 text-amber-700 border-amber-200',
  red: 'bg-red-50 text-red-700 border-red-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

const statusColorMap = {
  paid: 'green',
  verified: 'green',
  delivered: 'green',
  received: 'green',
  active: 'green',
  confirmed: 'blue',
  assigned: 'blue',
  dispatched: 'blue',
  in_transit: 'teal',
  processing: 'blue',
  partial: 'orange',
  pending: 'orange',
  ordered: 'orange',
  draft: 'slate',
  unpaid: 'red',
  cancelled: 'red',
  failed: 'red',
  inactive: 'slate',
};

export default function Badge({ children, color, status, className = '' }) {
  const resolvedColor = color || statusColorMap[String(status || '').toLowerCase()] || 'slate';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize ${
        variants[resolvedColor] || variants.slate
      } ${className}`}
    >
      {children || String(status || '').replace(/_/g, ' ')}
    </span>
  );
}
