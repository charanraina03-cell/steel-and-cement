import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Building2, BookOpen } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import Badge from '../../components/ui/Badge';
import { useToast } from '../../context/ToastContext';

const emptySupplier = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  gstin: '',
  address: '',
  city: '',
  state_name: 'Maharashtra',
  state_code: '27',
};

export default function SuppliersPage() {
  const { showToast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptySupplier);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [ledgerData, setLedgerData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/suppliers', { params: { search: search || undefined } });
      setSuppliers(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load suppliers'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/suppliers/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const openLedger = async (id) => {
    try {
      const res = await api.get(`/suppliers/${id}/ledger`);
      setLedgerData(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load supplier ledger'), 'error');
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await api.put(`/suppliers/${editing.id}`, form);
        showToast('Supplier updated');
      } else {
        await api.post('/suppliers', form);
        showToast('Supplier added');
      }
      setFormOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save supplier'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Suppliers"
        subtitle="Manage steel mills, cement depots, GSTINs, and payable balances"
        actions={
          <button
            onClick={() => { setEditing(null); setForm(emptySupplier); setFormOpen(true); }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Add Supplier
          </button>
        }
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier name, contact, phone, GSTIN..."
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
                  <th className="text-left px-4 py-3 font-semibold">Supplier</th>
                  <th className="text-left px-4 py-3 font-semibold">Contact</th>
                  <th className="text-left px-4 py-3 font-semibold">GSTIN / City</th>
                  <th className="text-right px-4 py-3 font-semibold">Orders</th>
                  <th className="text-right px-4 py-3 font-semibold">Payable Balance</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center text-slate-600">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="font-semibold text-slate-900">{s.name}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{s.contact_person || '—'}</div>
                      <div className="text-xs text-slate-500">{s.phone}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-mono text-slate-700">{s.gstin || '—'}</div>
                      <div className="text-xs text-slate-500">{s.city || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{s.total_orders}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                      {formatCurrency(s.outstanding_balance)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button onClick={() => openLedger(s.id)} title="Supplier Ledger" className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"><BookOpen className="w-4 h-4" /></button>
                      <button onClick={() => openDetail(s.id)} title="View Details" className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => { setEditing(s); setForm(s); setFormOpen(true); }} title="Edit" className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"><Pencil className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Supplier' : 'Add Supplier'}>
        <form onSubmit={handleSave} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Person</label>
            <input value={form.contact_person || ''} onChange={(e) => setForm({ ...form, contact_person: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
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
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={detail?.name || 'Supplier Details'} maxWidth="max-w-3xl">
        {detail && (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><div className="text-xs text-slate-500">Contact</div><div className="font-semibold">{detail.contact_person || '—'}</div></div>
              <div><div className="text-xs text-slate-500">Phone</div><div className="font-semibold">{detail.phone}</div></div>
              <div><div className="text-xs text-slate-500">Payable Balance</div><div className="font-bold text-red-600">{formatCurrency(detail.outstanding_balance)}</div></div>
            </div>
            <div>
              <h4 className="font-semibold text-slate-900 mb-2">Recent Purchase Orders</h4>
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr><th className="text-left p-2.5">PO #</th><th className="text-left p-2.5">Date</th><th className="text-right p-2.5">Total</th><th className="text-right p-2.5">Status</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detail.purchases?.map((p) => (
                      <tr key={p.id}>
                        <td className="p-2.5 font-semibold">{p.po_number}</td>
                        <td className="p-2.5">{formatDate(p.order_date)}</td>
                        <td className="p-2.5 text-right">{formatCurrency(p.grand_total)}</td>
                        <td className="p-2.5 text-right"><Badge status={p.status} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(ledgerData)} onClose={() => setLedgerData(null)} title={`Supplier Ledger · ${ledgerData?.supplier?.name || ''}`} maxWidth="max-w-3xl">
        {ledgerData && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl p-3">
              <span className="text-xs font-semibold text-amber-800">Closing Payable Balance</span>
              <span className="text-base font-bold text-amber-900 tabular-nums">{formatCurrency(ledgerData.closing_balance)}</span>
            </div>
            <div className="border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr><th className="text-left p-2.5">Date</th><th className="text-left p-2.5">Ref #</th><th className="text-left p-2.5">Type</th><th className="text-right p-2.5">Credit (Bill)</th><th className="text-right p-2.5">Debit (Paid)</th><th className="text-right p-2.5">Balance</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ledgerData.ledger?.map((e, i) => (
                    <tr key={i}>
                      <td className="p-2.5">{formatDate(e.tx_date)}</td>
                      <td className="p-2.5 font-mono">{e.ref_no}</td>
                      <td className="p-2.5">{e.tx_type}</td>
                      <td className="p-2.5 text-right text-amber-700">{Number(e.credit) > 0 ? formatCurrency(e.credit) : '—'}</td>
                      <td className="p-2.5 text-right text-emerald-600">{Number(e.debit) > 0 ? formatCurrency(e.debit) : '—'}</td>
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
