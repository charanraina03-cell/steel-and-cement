import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Receipt } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export default function ExpensesPage() {
  const { showToast } = useToast();
  const { hasPermission } = useAuth();
  const [data, setData] = useState({ items: [], byCategory: [], totalExpenses: 0 });
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterCat, setFilterCat] = useState('');
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category_id: '',
    title: '',
    amount: '',
    payment_mode: 'cash',
    reference_number: '',
    expense_date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [expRes, catRes] = await Promise.all([
        api.get(`/expenses${filterCat ? `?category_id=${filterCat}` : ''}`),
        api.get('/expenses/categories'),
      ]);
      setData(expRes.data.data);
      setCategories(catRes.data.data);
      if (!form.category_id && catRes.data.data[0]) {
        setForm((f) => ({ ...f, category_id: String(catRes.data.data[0].id) }));
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load expenses'), 'error');
    } finally {
      setLoading(false);
    }
  }, [filterCat, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/expenses', form);
      showToast('Expense recorded');
      setOpen(false);
      setForm({
        category_id: categories[0]?.id ? String(categories[0].id) : '',
        title: '',
        amount: '',
        payment_mode: 'cash',
        reference_number: '',
        expense_date: new Date().toISOString().slice(0, 10),
        notes: '',
      });
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to record expense'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/expenses/${id}`);
      showToast('Expense deleted');
      load();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Expense Management"
        subtitle="Track Transport, Labour, Loading/Unloading, Shop & Operational Expenses"
        actions={
          hasPermission('expenses.manage') && (
            <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs">
              <Plus className="w-4 h-4" />
              Add Expense
            </button>
          )
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
          <div className="text-xs text-slate-500 font-medium">Total Filtered Expenses</div>
          <div className="text-xl font-bold text-blue-700 mt-1 tabular-nums">{formatCurrency(data.totalExpenses)}</div>
        </div>
        {data.byCategory.slice(0, 3).map((c) => (
          <div key={c.category_name} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs text-slate-500 font-medium truncate">{c.category_name}</div>
            <div className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{formatCurrency(c.total_amount)}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
        <select
          value={filterCat}
          onChange={(e) => setFilterCat(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50"
        >
          <option value="">All Expense Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Expense #</th>
                <th className="text-left px-4 py-3 font-semibold">Date</th>
                <th className="text-left px-4 py-3 font-semibold">Category</th>
                <th className="text-left px-4 py-3 font-semibold">Title / Notes</th>
                <th className="text-left px-4 py-3 font-semibold">Mode</th>
                <th className="text-right px-4 py-3 font-semibold">Amount</th>
                {hasPermission('expenses.manage') && <th className="text-right px-4 py-3 font-semibold">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-blue-700 flex items-center gap-1.5">
                    <Receipt className="w-3.5 h-3.5" />
                    {e.expense_number}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(e.expense_date)}</td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-medium">{e.category_name}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{e.title}</div>
                    {e.notes && <div className="text-xs text-slate-400">{e.notes}</div>}
                  </td>
                  <td className="px-4 py-3 uppercase text-xs text-slate-600">{e.payment_mode}</td>
                  <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums">{formatCurrency(e.amount)}</td>
                  {hasPermission('expenses.manage') && (
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => handleDelete(e.id)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {data.items.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">No expenses recorded yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Record Business Expense">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
            <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Title</label>
            <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Diesel for Truck MH-12" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Amount (₹)</label>
              <input required type="number" step="0.01" min="1" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
              <input required type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Mode</label>
              <select value={form.payment_mode} onChange={(e) => setForm({ ...form, payment_mode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                <option value="cash">Cash</option>
                <option value="upi">UPI</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="card">Card</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Reference #</label>
              <input value={form.reference_number} onChange={(e) => setForm({ ...form, reference_number: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
