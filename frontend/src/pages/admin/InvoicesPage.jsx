import { useCallback, useEffect, useState } from 'react';
import { Eye, Printer, Search, Pencil } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function InvoicesPage() {
  const { showToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selected, setSelected] = useState(null);
  const [editInv, setEditInv] = useState(null);
  const [editForm, setEditForm] = useState({ discount_percent: 0, due_date: '', notes: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/invoices', {
        params: { search: search || undefined, payment_status: statusFilter || undefined },
      });
      setInvoices(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load invoices'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openInvoice = async (id) => {
    try {
      const res = await api.get(`/invoices/${id}`);
      setSelected(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const openEdit = (inv) => {
    setEditInv(inv);
    setEditForm({
      discount_percent: Number(inv.discount_percent || 0),
      due_date: inv.due_date ? String(inv.due_date).slice(0, 10) : '',
      notes: inv.notes || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/invoices/${editInv.id}`, editForm);
      showToast('Invoice updated and GST recalculated');
      setEditInv(null);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update invoice'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="GST Invoices"
        subtitle="Indian GST-compliant invoices with CGST/SGST & IGST calculation and print/PDF export"
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 no-print">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search invoice #, order #, customer..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Payment Statuses</option>
          <option value="unpaid">Unpaid</option>
          <option value="partial">Partial</option>
          <option value="paid">Paid</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden no-print">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Invoice #</th>
                  <th className="text-left px-4 py-3 font-semibold">Customer</th>
                  <th className="text-left px-4 py-3 font-semibold">Date</th>
                  <th className="text-right px-4 py-3 font-semibold">Taxable</th>
                  <th className="text-right px-4 py-3 font-semibold">GST</th>
                  <th className="text-right px-4 py-3 font-semibold">Grand Total</th>
                  <th className="text-right px-4 py-3 font-semibold">Paid</th>
                  <th className="text-center px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoices.map((inv) => {
                  const totalGst = Number(inv.cgst_amount) + Number(inv.sgst_amount) + Number(inv.igst_amount);
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{inv.invoice_number}</div>
                        <div className="text-xs text-slate-500">{inv.order_number}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{inv.company_name || inv.customer_name}</td>
                      <td className="px-4 py-3 text-xs text-slate-500">{formatDate(inv.invoice_date)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(inv.subtotal)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{formatCurrency(totalGst)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatCurrency(inv.grand_total)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-emerald-700">{formatCurrency(inv.paid_amount)}</td>
                      <td className="px-4 py-3 text-center"><Badge status={inv.payment_status} /></td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button onClick={() => openEdit(inv)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg">
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button onClick={() => openInvoice(inv.id)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg">
                          <Eye className="w-3.5 h-3.5" />
                          View / Print
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={`Tax Invoice ${selected?.invoice_number || ''}`} maxWidth="max-w-4xl">
        {selected && (
          <div className="space-y-6 text-sm">
            <div className="flex justify-end no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-xl">
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>

            <div className="border border-slate-200 rounded-xl p-6 space-y-6 bg-white">
              <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{selected.business?.business_name}</h2>
                  <p className="text-xs text-slate-600">{selected.business?.address}, {selected.business?.city} - {selected.business?.pincode}</p>
                  <p className="text-xs text-slate-600">GSTIN: <span className="font-mono font-semibold">{selected.business?.gstin}</span> &bull; State Code: {selected.business?.state_code}</p>
                </div>
                <div className="sm:text-right">
                  <div className="text-xs font-bold uppercase tracking-wider text-blue-600">TAX INVOICE</div>
                  <div className="text-base font-bold text-slate-900">{selected.invoice_number}</div>
                  <div className="text-xs text-slate-500">Date: {formatDate(selected.invoice_date)}</div>
                  <div className="text-xs text-slate-500">Order: {selected.order_number}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl text-xs">
                <div>
                  <div className="font-semibold text-slate-500 uppercase mb-1">Billed To</div>
                  <div className="font-bold text-slate-900 text-sm">{selected.company_name || selected.customer_name}</div>
                  <div>{selected.customer_address}, {selected.customer_city}</div>
                  <div>State: {selected.customer_state} ({selected.customer_state_code})</div>
                  <div>GSTIN: <span className="font-mono">{selected.customer_gstin || 'Unregistered'}</span></div>
                </div>
                <div className="sm:text-right">
                  <div className="font-semibold text-slate-500 uppercase mb-1">Payment Summary</div>
                  <div>Status: <Badge status={selected.payment_status} /></div>
                  <div className="mt-1">Paid: <span className="font-semibold">{formatCurrency(selected.paid_amount)}</span></div>
                  <div>Balance Due: <span className="font-bold text-red-600">{formatCurrency(Number(selected.grand_total) - Number(selected.paid_amount))}</span></div>
                </div>
              </div>

              <table className="w-full text-xs border border-slate-200">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="text-left p-2.5">Item</th>
                    <th className="text-right p-2.5">Qty</th>
                    <th className="text-right p-2.5">Rate</th>
                    <th className="text-right p-2.5">GST %</th>
                    <th className="text-right p-2.5">GST Amt</th>
                    <th className="text-right p-2.5">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {selected.items?.map((item) => (
                    <tr key={item.id}>
                      <td className="p-2.5 font-medium">{item.product_name} ({item.sku})</td>
                      <td className="p-2.5 text-right">{item.quantity} {item.unit}</td>
                      <td className="p-2.5 text-right">{formatCurrency(item.unit_price)}</td>
                      <td className="p-2.5 text-right">{item.gst_percent}%</td>
                      <td className="p-2.5 text-right">{formatCurrency(item.gst_amount)}</td>
                      <td className="p-2.5 text-right font-semibold">{formatCurrency(item.total_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex justify-end">
                <div className="w-full sm:w-72 space-y-1.5 text-xs">
                  <div className="flex justify-between"><span>Taxable Subtotal</span><span className="font-semibold">{formatCurrency(selected.subtotal)}</span></div>
                  {Number(selected.discount_amount) > 0 && (
                    <div className="flex justify-between text-emerald-700"><span>Discount ({selected.discount_percent}%)</span><span className="font-semibold">-{formatCurrency(selected.discount_amount)}</span></div>
                  )}
                  {selected.is_interstate ? (
                    <div className="flex justify-between"><span>IGST (Inter-state)</span><span className="font-semibold">{formatCurrency(selected.igst_amount)}</span></div>
                  ) : (
                    <>
                      <div className="flex justify-between"><span>CGST</span><span className="font-semibold">{formatCurrency(selected.cgst_amount)}</span></div>
                      <div className="flex justify-between"><span>SGST</span><span className="font-semibold">{formatCurrency(selected.sgst_amount)}</span></div>
                    </>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>Grand Total</span>
                    <span>{formatCurrency(selected.grand_total)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={Boolean(editInv)} onClose={() => setEditInv(null)} title={`Edit Invoice · ${editInv?.invoice_number || ''}`} maxWidth="max-w-md">
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Discount (%)</label>
            <input type="number" step="0.01" min="0" max="100" value={editForm.discount_percent} onChange={(e) => setEditForm({ ...editForm, discount_percent: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Due Date</label>
            <input type="date" value={editForm.due_date} onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <textarea rows={2} value={editForm.notes} onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setEditInv(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Updating...' : 'Save & Recalculate GST'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
