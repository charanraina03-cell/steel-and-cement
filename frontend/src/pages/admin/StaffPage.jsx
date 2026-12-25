import { useCallback, useEffect, useState } from 'react';
import { Plus, UserCog, Shield } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'sales_staff', label: 'Sales Staff' },
  { value: 'inventory_staff', label: 'Inventory Staff' },
  { value: 'accountant', label: 'Accountant' },
  { value: 'staff', label: 'General Staff' },
  { value: 'delivery', label: 'Delivery Driver' },
];

export default function StaffPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [allPermissions, setAllPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [permModalUser, setPermModalUser] = useState(null);
  const [selectedPerms, setSelectedPerms] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', role: 'sales_staff' });
  const [saving, setSaving] = useState(false);

  const isAdmin = ['super_admin', 'admin'].includes(user?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [staffRes, permRes] = await Promise.all([
        api.get('/staff'),
        api.get('/staff/permissions'),
      ]);
      setStaff(staffRes.data.data);
      setAllPermissions(permRes.data.data?.permissions || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load staff'), 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/staff', form);
      showToast('Staff member created');
      setOpen(false);
      setForm({ name: '', email: '', phone: '', password: '', role: 'sales_staff' });
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to create staff'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (member) => {
    try {
      await api.put(`/staff/${member.id}`, { is_active: member.is_active ? 0 : 1 });
      showToast('Staff status updated');
      load();
    } catch (err) {
      showToast(getErrorMessage(err), 'error');
    }
  };

  const openPermissions = async (member) => {
    try {
      const res = await api.get(`/staff/${member.id}/permissions`);
      setSelectedPerms(res.data.data.effective || []);
      setPermModalUser(member);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load permissions'), 'error');
    }
  };

  const togglePerm = (key) => {
    setSelectedPerms((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const savePermissions = async () => {
    if (!permModalUser) return;
    setSaving(true);
    try {
      await api.put(`/staff/${permModalUser.id}/permissions`, { permissions: selectedPerms });
      showToast('Permissions updated');
      setPermModalUser(null);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update permissions'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Staff, Roles & Permissions"
        subtitle="Manage Super Admin, Admin, Manager, Sales Staff, Inventory Staff, Accountant & Delivery accounts"
        actions={
          isAdmin && (
            <button onClick={() => setOpen(true)} className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-xs">
              <Plus className="w-4 h-4" />
              Add Staff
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
                <th className="text-left px-4 py-3 font-semibold">Name</th>
                <th className="text-left px-4 py-3 font-semibold">Email / Phone</th>
                <th className="text-left px-4 py-3 font-semibold">Role</th>
                <th className="text-left px-4 py-3 font-semibold">Joined</th>
                <th className="text-center px-4 py-3 font-semibold">Status</th>
                {isAdmin && <th className="text-right px-4 py-3 font-semibold">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {staff.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-900 flex items-center gap-2">
                    <UserCog className="w-4 h-4 text-blue-600" />
                    {m.name}
                  </td>
                  <td className="px-4 py-3">
                    <div className="text-slate-800">{m.email}</div>
                    <div className="text-xs text-slate-400">{m.phone || '—'}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold capitalize">
                      {String(m.role).replace('_', ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{formatDate(m.created_at)}</td>
                  <td className="px-4 py-3 text-center">
                    <Badge status={m.is_active ? 'verified' : 'cancelled'} label={m.is_active ? 'Active' : 'Disabled'} />
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button onClick={() => openPermissions(m)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100">
                        <Shield className="w-3.5 h-3.5" />
                        Permissions
                      </button>
                      <button onClick={() => toggleActive(m)} className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-50">
                        {m.is_active ? 'Disable' : 'Enable'}
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Create Staff Account">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
              <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Phone</label>
              <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
              <input required minLength={6} type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
              <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
                {ROLE_OPTIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={!!permModalUser} onClose={() => setPermModalUser(null)} title={`Permissions · ${permModalUser?.name || ''}`}>
        <div className="space-y-4">
          <p className="text-xs text-slate-500">Toggle individual module permissions for this staff member. Changes are enforced on backend APIs immediately.</p>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
            {allPermissions.map((p) => (
              <label key={p.perm_key} className="flex items-center justify-between px-3 py-2.5 hover:bg-slate-50 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-slate-800">{p.name} <span className="text-[11px] text-blue-600">({p.module})</span></div>
                  <div className="text-[11px] text-slate-400">{p.description}</div>
                </div>
                <input
                  type="checkbox"
                  checked={selectedPerms.includes(p.perm_key)}
                  onChange={() => togglePerm(p.perm_key)}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPermModalUser(null)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="button" onClick={savePermissions} disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Saving...' : 'Save Permissions'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
