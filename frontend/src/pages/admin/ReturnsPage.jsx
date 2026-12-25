import { useCallback, useEffect, useState } from 'react';
import { Plus, RotateCcw } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import Badge from '../../components/ui/Badge';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export default function ReturnsPage() {
  const { showToast } = useToast();
  const { hasPermission } = useAuth();
  const [returns, setReturns] = useState([]);
  const [products, setProducts] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    return_type: 'sales_return',
    customer_id: '',
    supplier_id: '',
    product_id: '',
    quantity: '',
    reason: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [retRes, prodRes, custRes, supRes] = await Promise.all([
        api.get('/returns'),
        api.get('/products'),
        api.get('/customers'),
        api.get('/suppliers'),
      ]);
      setReturns(retRes.data.data);
      setProducts(prodRes.data.data);
      setCustomers(custRes.data.data);
      setSuppliers(supRes.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load returns'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/returns', {
        return_type: form.return_type,
        customer_id: form.return_type === 'sales_return' ? Number(form.customer_id) || null : null,
        supplier_id: form.return_type === 'purchase_return' ? Number(form.supplier_id) || null : null,
        reason: form.reason,
        items: [{ product_id: Number(form.product_id), quantity: Number(form.quantity) }],
      });
      showToast('Return processed and stock updated');
      setOpen(false);
      setForm({ return_type: 'sales_return', customer_id: '', supplier_id: '', product_id: '', quantity: '', reason: '' });
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to process return'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales & Purchase Returns"
        subtitle="Process material returns with automatic MySQL stock & party balance adjustments"
        actions={
          hasPermission('returns.manage') && (
            <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs">
              <Plus className="w-4 h-4" />
              New Return
            </button>
          )
        }
      />

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Return #</th>
                <th className="text-left px-4 py-3 font-semibold">Type</th>
                <th className="text-left px-4 py-3 font-semibold">Party</th>
                <th className="text-left px-4 py-3 font-semibold">Date</th>
                <th className="text-left px-4 py-3 font-semibold">Reason</th>
                <th className="text-right px-4 py-3 font-semibold">Total (incl. GST)</th>
                <th className="text-center px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {returns.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-blue-700 flex items-center gap-1.5">
                    <RotateCcw className="w-3.5 h-3.5" />
                    {r.return_number}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-lg text-xs font-medium ${r.return_type === 'sales_return' ? 'bg-blue-50 text-blue-700' : 'bg-amber-50 text-amber-700'}`}>
                      {r.return_type === 'sales_return' ? 'Sales Return' : 'Purchase Return'}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.customer_name || r.supplier_name || '—'}</td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(r.return_date)}</td>
                  <td className="px-4 py-3 text-slate-500">{r.reason || '—'}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">{formatCurrency(r.total_amount)}</td>
                  <td className="px-4 py-3 text-center"><Badge status={r.status} /></td>
                </tr>
              ))}
              {returns.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No returns recorded yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Process Material Return">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Return Type</label>
            <select value={form.return_type} onChange={(e) => setForm({ ...form, return_type: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              <option value="sales_return">Sales Return (Customer → Yard Stock In)</option>
              <option value="purchase_return">Purchase Return (Yard → Supplier Stock Out)</option>
            </select>
          </div>

          {form.return_type === 'sales_return' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer</label>
              <select required value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="">Select Customer</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name} {c.company_name ? `(${c.company_name})` : ''}</option>)}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier</label>
              <select required value={form.supplier_id} onChange={(e) => setForm({ ...form, supplier_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="">Select Supplier</option>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
              <select required value={form.product_id} onChange={(e) => setForm({ ...form, product_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="">Select Product</option>
                {products.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
              <input required type="number" step="0.01" min="0.01" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Reason</label>
            <input required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="e.g. Damaged bags / Grade mismatch" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Processing...' : 'Process Return'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
