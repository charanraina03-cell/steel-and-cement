import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

export default function PortalPaymentsPage() {
  const { showToast } = useToast();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/portal/payments')
      .then((res) => setPayments(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load payments'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  if (loading) return <Spinner />;
  if (payments.length === 0) return <EmptyState title="No payments recorded yet" />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">Payment History</h1>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
            <tr>
              <th className="text-left p-3.5">Receipt #</th>
              <th className="text-left p-3.5">Invoice #</th>
              <th className="text-left p-3.5">Mode / Reference</th>
              <th className="text-left p-3.5">Date</th>
              <th className="text-right p-3.5">Amount</th>
              <th className="text-center p-3.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p.id}>
                <td className="p-3.5 font-semibold">{p.receipt_number}</td>
                <td className="p-3.5 text-slate-600">{p.invoice_number || '—'}</td>
                <td className="p-3.5 text-xs uppercase">{p.payment_mode.replace('_', ' ')} {p.reference_number ? `(${p.reference_number})` : ''}</td>
                <td className="p-3.5 text-xs text-slate-500">{formatDate(p.payment_date)}</td>
                <td className="p-3.5 text-right font-bold text-emerald-600">{formatCurrency(p.amount)}</td>
                <td className="p-3.5 text-center"><Badge status={p.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
