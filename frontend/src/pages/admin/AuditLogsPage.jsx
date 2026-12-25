import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatDate } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function AuditLogsPage() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/audit-logs${moduleFilter ? `?module=${moduleFilter}` : ''}`);
      setLogs(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load audit logs'), 'error');
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Audit Trail"
        subtitle="Immutable activity log of staff actions, permission changes, invoices, returns & backups"
      />

      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3">
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50">
          <option value="">All Modules</option>
          <option value="staff">Staff & Permissions</option>
          <option value="invoices">Invoices</option>
          <option value="expenses">Expenses</option>
          <option value="returns">Returns</option>
          <option value="warehouses">Warehouses</option>
          <option value="backup">Backup</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-2xs">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Timestamp</th>
                <th className="text-left px-4 py-3 font-semibold">User</th>
                <th className="text-left px-4 py-3 font-semibold">Module</th>
                <th className="text-left px-4 py-3 font-semibold">Action</th>
                <th className="text-left px-4 py-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">{formatDate(l.created_at)}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                      {l.user_name || 'System'}
                    </div>
                    <div className="text-[11px] text-slate-400 capitalize">{String(l.user_role || '').replace('_', ' ')}</div>
                  </td>
                  <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-lg bg-slate-100 text-slate-700 text-xs font-medium">{l.module}</span></td>
                  <td className="px-4 py-3 font-mono text-xs text-blue-700">{l.action}</td>
                  <td className="px-4 py-3 text-xs text-slate-600 max-w-md truncate">{l.details || '—'}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-500">No audit entries yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
