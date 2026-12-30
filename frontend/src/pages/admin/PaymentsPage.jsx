import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function PaymentsPage() {
  const { showToast } = useToast();
  const [payments, setPayments] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [partyFilter, setPartyFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    party_type: 'customer',
    invoice_id: '',
    purchase_id: '',
    amount: '',
    payment_mode: 'bank_transfer',
    reference_number: '',
    payment_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [saving, setSaving] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [payRes, invRes, purRes] = await Promise.all([
        api.get('/payments', {
          params: { party_type: partyFilter || undefined, payment_mode: modeFilter || undefined, search: search || undefined },
        }),
        api.get('/invoices'),
        api.get('/purchases'),
      ]);
      setPayments(payRes.data.data);
      setInvoices(invRes.data.data.filter((i) => i.payment_status !== 'paid'));
      setPurchases(purRes.data.data.filter((p) => p.payment_status !== 'paid' && p.status !== 'cancelled'));
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load payments'), 'error');
    } finally {
      setLoading(false);
    }
  }, [partyFilter, modeFilter, search, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRecord = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/payments', form);
      showToast('Verified payment recorded!');
      setCreateOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to record payment'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleVerify = async () => {
    if (!verifyTarget) return;
    setVerifying(true);
    try {
      await api.patch(`/payments/${verifyTarget.id}/verify`);
      showToast(`Payment ${verifyTarget.receipt_number} confirmed & customer notified!`);
      window.dispatchEvent(new Event('dms:notifications-updated'));
      setVerifyTarget(null);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Verification failed'), 'error');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payment Management"
        subtitle="Track customer receipts and supplier payouts across Cash, UPI, Bank Transfer, Card & Credit"
        actions={
          <button
            onClick={() => {
              setForm({
                party_type: 'customer',
                invoice_id: invoices[0]?.id || '',
                purchase_id: purchases[0]?.id || '',
                amount: '',
                payment_mode: 'bank_transfer',
                reference_number: '',
                payment_date: new Date().toISOString().slice(0, 10),
                notes: '',
              });
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Record Payment
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search receipt #, party, reference..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <select value={partyFilter} onChange={(e) => setPartyFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Parties</option>
          <option value="customer">Customer Receipts</option>
          <option value="supplier">Supplier Payouts</option>
        </select>
        <select value={modeFilter} onChange={(e) => setModeFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Modes</option>
          <option value="cash">Cash</option>
          <option value="upi">UPI</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="card">Card</option>
          <option value="credit">Credit</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Receipt #</th>
                  <th className="text-left px-4 py-3 font-semibold">Party</th>
                  <th className="text-left px-4 py-3 font-semibold">Document</th>
                  <th className="text-left px-4 py-3 font-semibold">Mode / Ref</th>
                  <th className="text-left px-4 py-3 font-semibold">Date</th>
                  <th className="text-right px-4 py-3 font-semibold">Amount</th>
                  <th className="text-center px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{p.receipt_number}</td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900 font-medium">{p.party_name}</div>
                      <div className="text-xs text-slate-500 capitalize">{p.party_type}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.invoice_number || p.po_number || 'On Account'}</td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium uppercase">{p.payment_mode.replace('_', ' ')}</div>
                      <div className="text-[11px] text-slate-500">{p.reference_number || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(p.payment_date)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-bold">
                      <span className={p.party_type === 'customer' ? 'text-emerald-600' : 'text-slate-900'}>
                        {formatCurrency(p.amount)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center"><Badge status={p.status} /></td>
                    <td className="px-4 py-3 text-right">
                      {p.status === 'pending' ? (
                        <button
                          onClick={() => setVerifyTarget(p)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Record Verified Payment" maxWidth="max-w-lg">
        <form onSubmit={handleRecord} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Direction *</label>
            <select value={form.party_type} onChange={(e) => setForm({ ...form, party_type: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="customer">Customer Payment (Receipt)</option>
              <option value="supplier">Supplier Payment (Payout)</option>
            </select>
          </div>

          {form.party_type === 'customer' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Unpaid Invoice *</label>
              <select required value={form.invoice_id} onChange={(e) => setForm({ ...form, invoice_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="">Choose invoice...</option>
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoice_number} — {inv.customer_name} (Bal: {formatCurrency(Number(inv.grand_total) - Number(inv.paid_amount))})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Select Unpaid Purchase Order *</label>
              <select required value={form.purchase_id} onChange={(e) => setForm({ ...form, purchase_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="">Choose PO...</option>
                {purchases.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} — {po.supplier_name} (Bal: {formatCurrency(Number(po.grand_total) - Number(po.paid_amount))})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹) *</label>
              <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode *</label>
              <select value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="bank_transfer">Bank Transfer (NEFT/RTGS)</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card">Card</option>
                <option value="credit">Credit</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference / UTR #</label>
              <input value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Date *</label>
              <input type="date" required value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Recording...' : 'Record Payment'}
            </button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={Boolean(verifyTarget)}
        onClose={() => setVerifyTarget(null)}
        onConfirm={handleVerify}
        loading={verifying}
        danger={false}
        title="Confirm & Verify Payment"
        message={`Verify payment ${verifyTarget?.receipt_number} of ${formatCurrency(verifyTarget?.amount)} from ${verifyTarget?.party_name}? This will update invoice balance and notify the customer.`}
        confirmText="Confirm Payment"
      />
    </div>
  );
}
