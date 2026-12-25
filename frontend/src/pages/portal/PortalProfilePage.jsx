import { useEffect, useState } from 'react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency } from '../../utils/format';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function PortalProfilePage() {
  const { showToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/portal/profile')
      .then((res) => setProfile(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load profile'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.put('/portal/profile', profile);
      setProfile(res.data.data);
      showToast('Profile updated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Update failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !profile) return <Spinner />;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Company &amp; Billing Profile</h1>
          <p className="text-sm text-slate-500">Manage your GSTIN, contact details, and site delivery address</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl px-4 py-2.5 text-right">
          <div className="text-[11px] text-slate-500">Outstanding Balance</div>
          <div className="text-base font-bold text-red-600">{formatCurrency(profile.outstanding_balance)}</div>
        </div>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Contact Name</label>
          <input required value={profile.name || ''} onChange={(e) => setProfile({ ...profile, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Company Name</label>
          <input value={profile.company_name || ''} onChange={(e) => setProfile({ ...profile, company_name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
          <input required value={profile.phone || ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN</label>
          <input value={profile.gstin || ''} onChange={(e) => setProfile({ ...profile, gstin: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
        </div>
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-700 mb-1">Address</label>
          <input value={profile.address || ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
          <input value={profile.city || ''} onChange={(e) => setProfile({ ...profile, city: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
            <input value={profile.state_code || ''} onChange={(e) => setProfile({ ...profile, state_code: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
            <input value={profile.pincode || ''} onChange={(e) => setProfile({ ...profile, pincode: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
        </div>
        <div className="sm:col-span-2 flex justify-end pt-2">
          <button type="submit" disabled={saving} className="px-5 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl">
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>
    </div>
  );
}
