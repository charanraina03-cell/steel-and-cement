import { useCallback, useEffect, useState } from 'react';
import { Truck, Pencil } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function DeliveriesPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [deliveries, setDeliveries] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');

  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    driver_id: '',
    vehicle_number: '',
    scheduled_date: '',
    status: 'pending',
    recipient_name: '',
    delivery_notes: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const delRes = await api.get('/deliveries', { params: { status: statusFilter || undefined } });
      setDeliveries(delRes.data.data);
      if (user?.role !== 'delivery') {
        const drvRes = await api.get('/deliveries/drivers');
        setDrivers(drvRes.data.data);
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load deliveries'), 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, user?.role, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openEdit = (d) => {
    setEditing(d);
    setForm({
      driver_id: d.driver_id || '',
      vehicle_number: d.vehicle_number || '',
      scheduled_date: d.scheduled_date ? String(d.scheduled_date).slice(0, 10) : '',
      status: d.status,
      recipient_name: d.recipient_name || '',
      delivery_notes: d.delivery_notes || '',
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.put(`/deliveries/${editing.id}`, {
        ...form,
        driver_id: form.driver_id ? Number(form.driver_id) : null,
      });
      showToast('Delivery updated');
      setEditing(null);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Update failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Delivery & Dispatch Management"
        subtitle="Assign fleet drivers, track dispatch status, and confirm site deliveries"
        actions={
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
            <option value="">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="assigned">Assigned</option>
            <option value="dispatched">Dispatched</option>
            <option value="in_transit">In Transit</option>
            <option value="delivered">Delivered</option>
            <option value="failed">Failed</option>
          </select>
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
                  <th className="text-left px-4 py-3 font-semibold">Tracking / Order</th>
                  <th className="text-left px-4 py-3 font-semibold">Customer &amp; Site</th>
                  <th className="text-left px-4 py-3 font-semibold">Driver / Vehicle</th>
                  <th className="text-left px-4 py-3 font-semibold">Scheduled</th>
                  <th className="text-center px-4 py-3 font-semibold">Status</th>
                  <th className="text-right px-4 py-3 font-semibold">Manage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {deliveries.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <Truck className="w-3.5 h-3.5 text-blue-600" />
                        {d.tracking_number}
                      </div>
                      <div className="text-xs text-slate-500">{d.order_number}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{d.customer_name}</div>
                      <div className="text-xs text-slate-500 truncate max-w-xs">{d.delivery_address || d.customer_city}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-slate-900">{d.driver_name || 'Unassigned'}</div>
                      <div className="text-xs text-slate-500">{d.vehicle_number || '—'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(d.scheduled_date)}</td>
                    <td className="px-4 py-3 text-center"><Badge status={d.status} /></td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openEdit(d)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg">
                        <Pencil className="w-3.5 h-3.5" />
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Update Delivery ${editing?.tracking_number || ''}`} maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          {user?.role !== 'delivery' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Driver</label>
              <select value={form.driver_id} onChange={(e) => setForm({ ...form, driver_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="">Unassigned</option>
                {drivers.map((drv) => (
                  <option key={drv.id} value={drv.id}>{drv.name} ({drv.phone})</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Vehicle Number</label>
              <input value={form.vehicle_number} onChange={(e) => setForm({ ...form, vehicle_number: e.target.value })} placeholder="MH-12-TR-4482" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Scheduled Date</label>
              <input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="pending">Pending</option>
              <option value="assigned">Assigned</option>
              <option value="dispatched">Dispatched</option>
              <option value="in_transit">In Transit</option>
              <option value="delivered">Delivered</option>
              <option value="failed">Failed</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Recipient Name (on Delivery)</label>
            <input value={form.recipient_name} onChange={(e) => setForm({ ...form, recipient_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input value={form.delivery_notes} onChange={(e) => setForm({ ...form, delivery_notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
