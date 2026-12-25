import { useCallback, useEffect, useState } from 'react';
import { Plus, CheckCircle, Eye, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function PurchasesPage() {
  const { showToast } = useToast();
  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(false);
  const [supplierId, setSupplierId] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [receiveNow, setReceiveNow] = useState(true);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ product_id: '', quantity: 1, unit_price: 0, gst_percent: 18 }]);
  const [saving, setSaving] = useState(false);

  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [poRes, supRes, prodRes] = await Promise.all([
        api.get('/purchases'),
        api.get('/suppliers'),
        api.get('/products'),
      ]);
      setPurchases(poRes.data.data);
      setSuppliers(supRes.data.data);
      setProducts(prodRes.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load purchases'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openCreate = () => {
    setSupplierId(suppliers[0]?.id || '');
    const firstProd = products[0];
    setItems([
      {
        product_id: firstProd?.id || '',
        quantity: 1,
        unit_price: firstProd?.purchase_price || 0,
        gst_percent: firstProd?.gst_percent || 18,
      },
    ]);
    setNotes('');
    setCreateOpen(true);
  };

  const handleProductChange = (idx, prodId) => {
    const prod = products.find((p) => String(p.id) === String(prodId));
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? {
              ...row,
              product_id: prodId,
              unit_price: prod?.purchase_price || 0,
              gst_percent: prod?.gst_percent || 18,
            }
          : row
      )
    );
  };

  const totals = items.reduce(
    (acc, item) => {
      const sub = Number(item.quantity || 0) * Number(item.unit_price || 0);
      const gst = (sub * Number(item.gst_percent || 0)) / 100;
      acc.subtotal += sub;
      acc.gst += gst;
      acc.grand += sub + gst;
      return acc;
    },
    { subtotal: 0, gst: 0, grand: 0 }
  );

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/purchases', {
        supplier_id: Number(supplierId),
        order_date: orderDate,
        receive_now: receiveNow,
        notes,
        items,
      });
      showToast(receiveNow ? 'Purchase created & inventory updated' : 'Purchase order created');
      setCreateOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create purchase'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async (id) => {
    try {
      await api.post(`/purchases/${id}/receive`);
      showToast('Stock received and inventory updated!');
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to receive stock'), 'error');
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/purchases/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Purchase Management"
        subtitle="Create supplier purchase orders, calculate GST, and receive stock into inventory"
        actions={
          <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl">
            <Plus className="w-4 h-4" />
            New Purchase Order
          </button>
        }
      />

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">PO #</th>
                  <th className="text-left px-4 py-3 font-semibold">Supplier</th>
                  <th className="text-left px-4 py-3 font-semibold">Date</th>
                  <th className="text-right px-4 py-3 font-semibold">Grand Total</th>
                  <th className="text-right px-4 py-3 font-semibold">Paid</th>
                  <th className="text-center px-4 py-3 font-semibold">Payment</th>
                  <th className="text-center px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {purchases.map((po) => (
                  <tr key={po.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-semibold text-slate-900">{po.po_number}</td>
                    <td className="px-4 py-3 text-slate-700">{po.supplier_name}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(po.order_date)}</td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatCurrency(po.grand_total)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-slate-600">{formatCurrency(po.paid_amount)}</td>
                    <td className="px-4 py-3 text-center"><Badge status={po.payment_status} /></td>
                    <td className="px-4 py-3 text-center"><Badge status={po.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button onClick={() => openDetail(po.id)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="View PO">
                          <Eye className="w-4 h-4" />
                        </button>
                        {po.status === 'ordered' && (
                          <button onClick={() => handleReceive(po.id)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg">
                            <CheckCircle className="w-3.5 h-3.5" />
                            Receive
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Purchase Order" maxWidth="max-w-3xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Supplier *</label>
              <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Order Date *</label>
              <input type="date" required value={orderDate} onChange={(e) => setOrderDate(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setItems([...items, { product_id: products[0]?.id || '', quantity: 1, unit_price: products[0]?.purchase_price || 0, gst_percent: products[0]?.gst_percent || 18 }])
                }
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                + Add Item
              </button>
            </div>
            {items.map((row, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-xl">
                <select value={row.product_id} onChange={(e) => handleProductChange(idx, e.target.value)} className="col-span-5 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white">
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <input type="number" step="0.01" min="0.01" value={row.quantity} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} placeholder="Qty" className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <input type="number" step="0.01" value={row.unit_price} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_price: e.target.value } : r)))} placeholder="Price" className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <input type="number" step="0.01" value={row.gst_percent} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, gst_percent: e.target.value } : r)))} placeholder="GST%" className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <button type="button" onClick={() => items.length > 1 && setItems(items.filter((_, i) => i !== idx))} className="col-span-1 flex justify-center text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 p-4 rounded-xl">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input type="checkbox" checked={receiveNow} onChange={(e) => setReceiveNow(e.target.checked)} />
              Confirm stock receipt immediately (updates inventory)
            </label>
            <div className="text-right text-xs space-y-1">
              <div>Subtotal: <span className="font-semibold">{formatCurrency(totals.subtotal)}</span></div>
              <div>GST: <span className="font-semibold">{formatCurrency(totals.gst)}</span></div>
              <div className="text-sm font-bold text-slate-900">Grand Total: {formatCurrency(totals.grand)}</div>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Creating...' : 'Create PO'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Purchase Order ${detail?.po_number || ''}`} maxWidth="max-w-3xl">
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><div className="text-xs text-slate-500">Supplier</div><div className="font-semibold">{detail.supplier_name}</div></div>
              <div><div className="text-xs text-slate-500">Date</div><div className="font-semibold">{formatDate(detail.order_date)}</div></div>
              <div><div className="text-xs text-slate-500">Grand Total</div><div className="font-bold">{formatCurrency(detail.grand_total)}</div></div>
              <div><div className="text-xs text-slate-500">Status</div><Badge status={detail.status} /></div>
            </div>
            <table className="w-full text-xs border border-slate-200 rounded-xl overflow-hidden">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left p-2.5">Product</th><th className="text-right p-2.5">Qty</th><th className="text-right p-2.5">Rate</th><th className="text-right p-2.5">GST</th><th className="text-right p-2.5">Total</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detail.items?.map((i) => (
                  <tr key={i.id}>
                    <td className="p-2.5 font-medium">{i.product_name}</td>
                    <td className="p-2.5 text-right">{i.quantity} {i.unit}</td>
                    <td className="p-2.5 text-right">{formatCurrency(i.unit_price)}</td>
                    <td className="p-2.5 text-right">{formatCurrency(i.gst_amount)} ({i.gst_percent}%)</td>
                    <td className="p-2.5 text-right font-semibold">{formatCurrency(i.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </div>
  );
}
