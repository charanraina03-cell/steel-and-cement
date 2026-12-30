import { useCallback, useEffect, useState } from 'react';
import { Eye, Printer, CreditCard } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

export default function PortalInvoicesPage() {
  const { showToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [selected, setSelected] = useState(null);
  const [payInvoice, setPayInvoice] = useState(null);
  const [payForm, setPayForm] = useState({ amount: '', payment_mode: 'upi', reference_number: '', notes: '' });
  const [paying, setPaying] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/portal/invoices')
      .then((res) => setInvoices(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load invoices'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openPayModal = (inv) => {
    const balance = Math.max(0, Number(inv.grand_total) - Number(inv.paid_amount));
    setPayInvoice(inv);
    setPayForm({ amount: balance.toFixed(2), payment_mode: 'upi', reference_number: '', notes: '' });
  };

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    setPaying(true);
    try {
      await api.post('/portal/payments', {
        invoice_id: payInvoice.id,
        ...payForm,
      });
      showToast('Payment submitted! You will receive a confirmation notification once verified.');
      window.dispatchEvent(new Event('dms:notifications-updated'));
      setPayInvoice(null);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Payment submission failed'), 'error');
    } finally {
      setPaying(false);
    }
  };

  const openInvoice = async (id) => {
    try {
      const res = await api.get(`/portal/invoices/${id}`);
      setSelected(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  if (loading) return <Spinner />;
  if (invoices.length === 0) return <EmptyState title="No invoices yet" description="GST invoices will appear here once generated for your orders." />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900 no-print">My GST Invoices</h1>
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden no-print">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
            <tr>
              <th className="text-left p-3.5">Invoice #</th>
              <th className="text-left p-3.5">Order #</th>
              <th className="text-left p-3.5">Date</th>
              <th className="text-right p-3.5">Total</th>
              <th className="text-right p-3.5">Paid</th>
              <th className="text-center p-3.5">Status</th>
              <th className="text-right p-3.5">View</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <tr key={inv.id}>
                <td className="p-3.5 font-semibold">{inv.invoice_number}</td>
                <td className="p-3.5 text-slate-600">{inv.order_number}</td>
                <td className="p-3.5 text-xs text-slate-500">{formatDate(inv.invoice_date)}</td>
                <td className="p-3.5 text-right font-semibold">{formatCurrency(inv.grand_total)}</td>
                <td className="p-3.5 text-right text-emerald-700">{formatCurrency(inv.paid_amount)}</td>
                <td className="p-3.5 text-center"><Badge status={inv.payment_status} /></td>
                <td className="p-3.5 text-right space-x-1.5">
                  {inv.payment_status !== 'paid' && (
                    <button onClick={() => openPayModal(inv)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200">
                      <CreditCard className="w-3.5 h-3.5" /> Pay Now
                    </button>
                  )}
                  <button onClick={() => openInvoice(inv.id)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-blue-50 text-blue-700 rounded-lg">
                    <Eye className="w-3.5 h-3.5" /> View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Invoice ${selected?.invoice_number || ''}`} maxWidth="max-w-3xl">
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-end no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-900 text-white rounded-lg font-semibold">
                <Printer className="w-3.5 h-3.5" /> Print / PDF
              </button>
            </div>
            <div className="border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-sm font-bold">{selected.business?.business_name}</div>
                  <div>GSTIN: {selected.business?.gstin}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-sm">{selected.invoice_number}</div>
                  <div>Date: {formatDate(selected.invoice_date)}</div>
                </div>
              </div>
              <table className="w-full border border-slate-200">
                <thead className="bg-slate-50">
                  <tr><th className="text-left p-2">Item</th><th className="text-right p-2">Qty</th><th className="text-right p-2">Rate</th><th className="text-right p-2">Total</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selected.items?.map((i) => (
                    <tr key={i.id}>
                      <td className="p-2">{i.product_name}</td>
                      <td className="p-2 text-right">{i.quantity} {i.unit}</td>
                      <td className="p-2 text-right">{formatCurrency(i.unit_price)}</td>
                      <td className="p-2 text-right font-semibold">{formatCurrency(i.total_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="text-right space-y-1">
                <div>Subtotal: {formatCurrency(selected.subtotal)}</div>
                {selected.is_interstate ? (
                  <div>IGST: {formatCurrency(selected.igst_amount)}</div>
                ) : (
                  <div>CGST: {formatCurrency(selected.cgst_amount)} | SGST: {formatCurrency(selected.sgst_amount)}</div>
                )}
                <div className="text-sm font-bold">Grand Total: {formatCurrency(selected.grand_total)}</div>
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Modal open={Boolean(payInvoice)} onClose={() => setPayInvoice(null)} title={`Pay Invoice ${payInvoice?.invoice_number || ''}`} maxWidth="max-w-md">
        {payInvoice && (
          <form onSubmit={handlePaySubmit} className="space-y-4">
            <div className="bg-slate-50 rounded-xl p-3 text-xs flex justify-between">
              <span className="text-slate-500">Remaining Balance</span>
              <span className="font-bold text-slate-900">{formatCurrency(Number(payInvoice.grand_total) - Number(payInvoice.paid_amount))}</span>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Amount (₹) *</label>
              <input type="number" step="0.01" min="1" required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode *</label>
              <select value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer (NEFT/RTGS/IMPS)</option>
                <option value="card">Card</option>
                <option value="cash">Cash</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">UTR / Transaction Reference # *</label>
              <input required value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} placeholder="e.g. UPI-4192837465" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
              <input value={payForm.notes} onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })} placeholder="Optional remarks" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPayInvoice(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
              <button type="submit" disabled={paying} className="px-5 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
                {paying ? 'Submitting...' : 'Submit Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
