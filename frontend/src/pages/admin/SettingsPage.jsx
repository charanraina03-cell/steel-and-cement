import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import PageHeader from '../../components/ui/PageHeader';
import Spinner from '../../components/ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

export default function SettingsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => setForm(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load settings'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/settings', form);
      setForm(res.data.data);
      showToast('Business settings saved');
    } catch (err) {
      showToast(getErrorMessage(err, 'Save failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !form) return <Spinner />;

  return (
    <div className="space-y-6 max-w-4xl">
      <PageHeader
        title="Business & GST Settings"
        subtitle="Configure distributor legal profile, GSTIN, state code (for CGST/SGST vs IGST), and document prefixes"
      />

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Business Legal Name</label>
          <input value={form.business_name || ''} onChange={(e) => setForm({ ...form, business_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
          <input value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State Name</label>
            <input value={form.state_name || ''} onChange={(e) => setForm({ ...form, state_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
            <input value={form.state_code || ''} onChange={(e) => setForm({ ...form, state_code: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
          <input value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Billing Email</label>
          <input value={form.email || ''} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Registered Address</label>
          <input value={form.address || ''} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
          <input value={form.city || ''} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
          <input value={form.pincode || ''} onChange={(e) => setForm({ ...form, pincode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:col-span-2 pt-2 border-t border-slate-100">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Prefix</label>
            <input value={form.invoice_prefix || 'INV'} onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">PO Prefix</label>
            <input value={form.po_prefix || 'PO'} onChange={(e) => setForm({ ...form, po_prefix: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Order Prefix</label>
            <input value={form.order_prefix || 'SO'} onChange={(e) => setForm({ ...form, order_prefix: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Receipt Prefix</label>
            <input value={form.receipt_prefix || 'RCPT'} onChange={(e) => setForm({ ...form, receipt_prefix: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
        </div>

        {['super_admin', 'admin'].includes(user?.role) && (
          <div className="sm:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await api.get('/backup/export');
                  const blob = new Blob([JSON.stringify(res.data.data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `steel-cement-dms-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  showToast('Full database backup exported');
                } catch (err) {
                  showToast(getErrorMessage(err, 'Backup export failed'), 'error');
                }
              }}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl"
            >
              Download JSON Backup
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl">
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
