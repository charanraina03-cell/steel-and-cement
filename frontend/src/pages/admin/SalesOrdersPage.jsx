import { useCallback, useEffect, useState } from 'react';
import { Plus, FileText, Eye, Trash2, Search, CheckCircle2, X, RefreshCw } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function SalesOrdersPage() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState([{ product_id: '', quantity: 1, unit_price: 0, gst_percent: 18 }]);
  const [saving, setSaving] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmedBanner, setConfirmedBanner] = useState(null);

  const [detail, setDetail] = useState(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [ordRes, custRes, prodRes] = await Promise.all([
        api.get('/orders', { params: { status: statusFilter || undefined, search: search || undefined } }),
        api.get('/customers'),
        api.get('/products'),
      ]);
      setOrders(ordRes.data.data);
      setCustomers(custRes.data.data);
      setProducts(prodRes.data.data);
    } catch (err) {
      if (!silent) showToast(getErrorMessage(err, 'Failed to load orders'), 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [statusFilter, search, showToast]);

  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 15000);
    return () => clearInterval(timer);
  }, [load]);

  const openCreate = () => {
    setCustomerId(customers[0]?.id || '');
    const fp = products[0];
    setItems([{ product_id: fp?.id || '', quantity: 1, unit_price: fp?.selling_price || 0, gst_percent: fp?.gst_percent || 18 }]);
    setDeliveryAddress('');
    setNotes('');
    setCreateOpen(true);
  };

  const handleProductChange = (idx, prodId) => {
    const prod = products.find((p) => String(p.id) === String(prodId));
    setItems((prev) =>
      prev.map((row, i) =>
        i === idx
          ? { ...row, product_id: prodId, unit_price: prod?.selling_price || 0, gst_percent: prod?.gst_percent || 18 }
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
      await api.post('/orders', { customer_id: Number(customerId), items, delivery_address: deliveryAddress, notes });
      showToast('Sales order created & stock reserved');
      window.dispatchEvent(new Event('dms:notifications-updated'));
      setCreateOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Order creation failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (orderId, status) => {
    try {
      const res = await api.patch(`/orders/${orderId}/status`, { status });
      const orderNum = res.data?.data?.order_number || `#${orderId}`;
      const emailResult = res.data?.meta?.emailResult;
      const recipientEmail = res.data?.meta?.recipientEmail;
      if (status === 'confirmed') {
        const emailNote = emailResult?.sent
          ? ` Confirmation email sent to ${recipientEmail}.`
          : emailResult?.reason === 'smtp_not_configured'
            ? ' (Email not sent: SMTP_HOST/SMTP_USER/SMTP_PASS not set in Render Environment.)'
            : emailResult?.reason === 'no_recipient'
              ? ' (Email not sent: customer has no email address.)'
              : ` (Email failed: ${emailResult?.reason || 'unknown error'})`;
        setConfirmedBanner(`Order ${orderNum} confirmed!${emailNote}`);
        showToast(emailResult?.sent ? `Order ${orderNum} confirmed & email sent!` : `Order ${orderNum} confirmed!`, emailResult?.sent ? 'success' : 'error');
      } else {
        showToast(`Order marked as ${status}`);
      }
      window.dispatchEvent(new Event('dms:notifications-updated'));
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Status update failed'), 'error');
    }
  };

  const handleConfirmOrder = async () => {
    if (!confirmTarget) return;
    setConfirming(true);
    try {
      await handleStatusChange(confirmTarget.id, 'confirmed');
      setConfirmTarget(null);
    } finally {
      setConfirming(false);
    }
  };

  const handleGenerateInvoice = async (orderId) => {
    try {
      await api.post('/invoices/generate', { order_id: orderId });
      showToast('GST Invoice generated!');
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to generate invoice'), 'error');
    }
  };

  const openDetail = async (id) => {
    try {
      const res = await api.get(`/orders/${id}`);
      setDetail(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sales Orders"
        subtitle="Manage customer orders, transactional stock reservations, status lifecycle, and GST invoicing"
        actions={
          <div className="flex items-center gap-2">
            <button onClick={() => load()} className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-xl">
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
            <button onClick={openCreate} className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl">
              <Plus className="w-4 h-4" />
              Create Sales Order
            </button>
          </div>
        }
      />

      {confirmedBanner && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm font-medium">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{confirmedBanner}</span>
          </div>
          <button onClick={() => setConfirmedBanner(null)} className="text-emerald-600 hover:text-emerald-800 p-1">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search order # or customer..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="processing">Processing</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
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
                  <th className="text-left px-4 py-3 font-semibold">Order #</th>
                  <th className="text-left px-4 py-3 font-semibold">Customer</th>
                  <th className="text-left px-4 py-3 font-semibold">Source</th>
                  <th className="text-right px-4 py-3 font-semibold">Amount</th>
                  <th className="text-center px-4 py-3 font-semibold">Order Status</th>
                  <th className="text-center px-4 py-3 font-semibold">Invoice</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{ord.order_number}</div>
                      <div className="text-xs text-slate-500">{formatDate(ord.created_at)}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{ord.company_name || ord.customer_name}</td>
                    <td className="px-4 py-3"><Badge color={ord.order_source === 'portal' ? 'teal' : 'slate'}>{ord.order_source}</Badge></td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatCurrency(ord.grand_total)}</td>
                    <td className="px-4 py-3 text-center">
                      <select
                        value={ord.status}
                        disabled={ord.status === 'cancelled'}
                        onChange={(e) => handleStatusChange(ord.id, e.target.value)}
                        className="text-xs font-medium border border-slate-200 rounded-lg px-2 py-1 bg-white"
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="processing">Processing</option>
                        <option value="dispatched">Dispatched</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {ord.invoice_number ? (
                        <Badge status={ord.payment_status}>{ord.invoice_number}</Badge>
                      ) : ord.status !== 'cancelled' ? (
                        <button onClick={() => handleGenerateInvoice(ord.id)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg">
                          <FileText className="w-3.5 h-3.5" />
                          Generate
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 text-right space-x-1">
                      {ord.status === 'pending' && (
                        <button
                          onClick={() => setConfirmTarget(ord)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg border border-emerald-200"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Confirm Order
                        </button>
                      )}
                      <button onClick={() => openDetail(ord.id)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"><Eye className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Sales Order" maxWidth="max-w-3xl">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Customer *</label>
              <select required value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.company_name || c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Address</label>
              <input value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Defaults to customer address" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Order Items (Live Stock Checked)</span>
              <button
                type="button"
                onClick={() =>
                  setItems([...items, { product_id: products[0]?.id || '', quantity: 1, unit_price: products[0]?.selling_price || 0, gst_percent: products[0]?.gst_percent || 18 }])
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
                    <option key={p.id} value={p.id}>{p.name} (Avail: {p.available_stock} {p.unit})</option>
                  ))}
                </select>
                <input type="number" step="0.01" min="0.01" value={row.quantity} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)))} className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <input type="number" step="0.01" value={row.unit_price} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, unit_price: e.target.value } : r)))} className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <input type="number" step="0.01" value={row.gst_percent} onChange={(e) => setItems((prev) => prev.map((r, i) => (i === idx ? { ...r, gst_percent: e.target.value } : r)))} className="col-span-2 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg" />
                <button type="button" onClick={() => items.length > 1 && setItems(items.filter((_, i) => i !== idx))} className="col-span-1 flex justify-center text-red-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="bg-slate-50 p-4 rounded-xl text-right text-xs space-y-1">
            <div>Subtotal: <span className="font-semibold">{formatCurrency(totals.subtotal)}</span></div>
            <div>GST: <span className="font-semibold">{formatCurrency(totals.gst)}</span></div>
            <div className="text-sm font-bold text-slate-900">Grand Total: {formatCurrency(totals.grand)}</div>
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Reserving Stock...' : 'Confirm Order'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(detail)} onClose={() => setDetail(null)} title={`Order ${detail?.order_number || ''}`} maxWidth="max-w-3xl">
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><div className="text-xs text-slate-500">Customer</div><div className="font-semibold">{detail.company_name || detail.customer_name}</div></div>
              <div><div className="text-xs text-slate-500">Status</div><Badge status={detail.status} /></div>
              <div><div className="text-xs text-slate-500">Total</div><div className="font-bold">{formatCurrency(detail.grand_total)}</div></div>
              <div className="sm:col-span-3"><div className="text-xs text-slate-500">Delivery Address</div><div>{detail.delivery_address || '—'}</div></div>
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
      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleConfirmOrder}
        loading={confirming}
        danger={false}
        title="Confirm Sales Order"
        message={`Confirm order ${confirmTarget?.order_number} for ${confirmTarget?.company_name || confirmTarget?.customer_name}? A confirmation notification will be sent immediately.`}
        confirmText="Confirm Order"
      />
    </div>
  );
}
