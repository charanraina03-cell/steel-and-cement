import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, BookOpen } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import Badge from '../../components/ui/Badge';
import { useToast } from '../../context/ToastContext';

const emptyCustomer = {
  name: '',
  company_name: '',
  phone: '',
  email: '',
  gstin: '',
  address: '',
  city: '',
  state_name: 'Maharashtra',
  state_code: '27',
  pincode: '',
  credit_limit: 500000,
  portal_password: '',
};

export default function CustomersPage() {
  const { showToast } = useToast();
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyCustomer);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [ledgerData, setLedgerData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/customers', { params: { search: search || undefined } });
      setCustomers(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load customers'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/customers/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const openLedger = async (id) => {
    try {
      const res = await api.get(`/customers/${id}/ledger`);
      setLedgerData(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load ledger'), 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/customers/${editing.id}`, form);
        showToast('Customer updated');
      } else {
        await api.post('/customers', form);
        showToast('Customer added');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Save failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers & Contractors"
        subtitle="Manage B2B buyers, GSTIN records, credit limits, and outstanding balances"
        actions={
          <button
            onClick={() => { setEditing(null); setForm(emptyCustomer); setFormOpen(true); }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, company, phone, or GSTIN..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
        </div>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Customer / Company</th>
                  <th className="text-left px-4 py-3 font-semibold">Contact</th>
                  <th className="text-left px-4 py-3 font-semibold">GSTIN / State</th>
                  <th className="text-right px-4 py-3 font-semibold">Orders</th>
                  <th className="text-right px-4 py-3 font-semibold">Outstanding</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{c.company_name || c.name}</div>
                      <div className="text-xs text-slate-500">{c.name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-800">{c.phone}</div>
                      <div className="text-xs text-slate-500">{c.email || '—'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-mono text-slate-700">{c.gstin || 'Unregistered'}</div>
                      <div className="text-xs text-slate-500">{c.city}, {c.state_name} ({c.state_code})</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{c.total_orders}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      <span className={Number(c.outstanding_balance) > 0 ? 'text-red-600' : 'text-emerald-600'}>
                        {formatCurrency(c.outstanding_balance)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button onClick={() => openLedger(c.id)} title="Customer Ledger" className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"><BookOpen className="w-4 h-4" /></button>
                      <button onClick={() => openDetail(c.id)} title="View Details" className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => { setEditing(c); setForm({ ...c, portal_password: '' }); setFormOpen(true); }} title="Edit" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"><Pencil className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Customer' : 'Add Customer'}>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
            <input value={form.company_name || ''} onChange={(e) => setForm({ ...form, company_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
            <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input type="email" value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
            <input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Limit (₹)</label>
            <input type="number" value={form.credit_limit} onChange={(e) => setForm({ ...form, credit_limit: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
            <input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
            <input value={form.state_code || '27'} onChange={(e) => setForm({ ...form, state_code: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          {!editing && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Optional Portal Login Password</label>
              <input type="password" value={form.portal_password} onChange={(e) => setForm({ ...form, portal_password: e.target.value })} placeholder="Leave blank if offline customer only" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          )}
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.company_name || detail?.name || 'Customer Profile'} maxWidth="max-w-3xl">
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><div className="text-xs text-slate-500">Contact</div><div className="font-semibold">{detail.phone}</div></div>
              <div><div className="text-xs text-slate-500">GSTIN</div><div className="font-mono text-xs">{detail.gstin || '—'}</div></div>
              <div><div className="text-xs text-slate-500">Credit Limit</div><div className="font-semibold">{formatCurrency(detail.credit_limit)}</div></div>
              <div><div className="text-xs text-slate-500">Outstanding</div><div className="font-bold text-red-600">{formatCurrency(detail.outstanding_balance)}</div></div>
            </div>
            <div>
              <h4 className="font-semibold mb-2">Order History</h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="text-left p-2.5">Order #</th><th className="text-left p-2.5">Date</th><th className="text-right p-2.5">Total</th><th className="text-right p-2.5">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.orders?.map((o) => (
                      <tr key={o.id}>
                        <td className="p-2.5 font-semibold">{o.order_number}</td>
                        <td className="p-2.5">{formatDate(o.created_at)}</td>
                        <td className="p-2.5 text-right">{formatCurrency(o.grand_total)}</td>
                        <td className="p-2.5 text-right"><Badge status={o.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(ledgerData)} onClose={() => setLedgerData(null)} title={`Customer Ledger · ${ledgerData?.customer?.company_name || ledgerData?.customer?.name || ''}`} maxWidth="max-w-3xl">
        {ledgerData && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between bg-blue-50 border border-blue-200 rounded-xl p-3">
              <span className="text-xs font-semibold text-blue-800">Closing Balance</span>
              <span className="text-base font-bold text-blue-900 tabular-nums">{formatCurrency(ledgerData.closing_balance)}</span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr><th className="text-left p-2.5">Date</th><th className="text-left p-2.5">Ref #</th><th className="text-left p-2.5">Type</th><th className="text-right p-2.5">Debit</th><th className="text-right p-2.5">Credit</th><th className="text-right p-2.5">Balance</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.ledger?.map((e, i) => (
                    <tr key={i}>
                      <td className="p-2.5">{formatDate(e.tx_date)}</td>
                      <td className="p-2.5 font-mono">{e.ref_no}</td>
                      <td className="p-2.5">{e.tx_type}</td>
                      <td className="p-2.5 text-right text-rose-600">{Number(e.debit) > 0 ? formatCurrency(e.debit) : '—'}</td>
                      <td className="p-2.5 text-right text-emerald-600">{Number(e.credit) > 0 ? formatCurrency(e.credit) : '—'}</td>
                      <td className="p-2.5 text-right font-bold">{formatCurrency(e.balance)}</td>
                    </tr>
                  ))}
                  {(!ledgerData.ledger || ledgerData.ledger.length === 0) && (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-500">No ledger entries yet</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
