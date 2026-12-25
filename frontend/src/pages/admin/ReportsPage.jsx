import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import api, { getErrorMessage } from '../../api/client';
import { exportToCsv, formatCurrency, formatDate, formatNumber } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

const reportTabs = [
  { id: 'sales', label: 'Sales Reports' },
  { id: 'purchases', label: 'Purchases' },
  { id: 'inventory', label: 'Stock Valuation' },
  { id: 'pnl', label: 'Profit & Loss' },
  { id: 'gst', label: 'GST Report' },
  { id: 'expenses', label: 'Expense Report' },
  { id: 'outstanding', label: 'Outstanding' },
  { id: 'deliveries', label: 'Deliveries' },
];

export default function ReportsPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('sales');
  const [period, setPeriod] = useState('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = { from: from || undefined, to: to || undefined };
      let res;
      if (tab === 'sales') res = await api.get('/reports/sales', { params: { ...params, period } });
      else if (tab === 'purchases') res = await api.get('/reports/purchases', { params });
      else if (tab === 'inventory') res = await api.get('/reports/inventory');
      else if (tab === 'pnl') res = await api.get('/reports/profit-loss', { params });
      else if (tab === 'gst') res = await api.get('/reports/gst', { params });
      else if (tab === 'expenses') res = await api.get('/reports/expenses', { params });
      else if (tab === 'outstanding') res = await api.get('/reports/outstanding');
      else res = await api.get('/reports/deliveries');
      setData(res.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load report'), 'error');
    } finally {
      setLoading(false);
    }
  }, [tab, period, from, to, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = () => {
    if (!data) return;
    if (Array.isArray(data)) exportToCsv(`${tab}-report.csv`, data);
    else if (tab === 'outstanding') exportToCsv('customer-outstanding.csv', data.customers || []);
    else exportToCsv(`${tab}-report.csv`, [data]);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time financial, GST, stock valuation, and operational reports"
        actions={
          <div className="flex items-center gap-2 no-print">
            <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-sm font-medium rounded-xl">
              Print / PDF
            </button>
            <button onClick={handleExport} className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-xl">
              <Download className="w-4 h-4" />
              Export CSV
            </button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200">
        {reportTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl transition-colors ${
              tab === t.id ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {['sales', 'purchases', 'pnl', 'gst'].includes(tab) && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-end gap-3">
          {tab === 'sales' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Granularity</label>
              <select value={period} onChange={(e) => setPeriod(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="annual">Annual</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">From Date</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">To Date</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          {(from || to) && (
            <button onClick={() => { setFrom(''); setTo(''); }} className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900">
              Reset Dates
            </button>
          )}
        </div>
      )}

      {loading ? (
        <Spinner />
      ) : tab === 'sales' && Array.isArray(data) ? (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="period_label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v) => formatCurrency(v)} />
                <Bar dataKey="grand_total" name="Gross Sales" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr><th className="text-left p-3">Period</th><th className="text-right p-3">Orders</th><th className="text-right p-3">Taxable</th><th className="text-right p-3">GST</th><th className="text-right p-3">Grand Total</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((r) => (
                  <tr key={r.period_label}>
                    <td className="p-3 font-semibold">{r.period_label}</td>
                    <td className="p-3 text-right">{r.order_count}</td>
                    <td className="p-3 text-right">{formatCurrency(r.subtotal)}</td>
                    <td className="p-3 text-right">{formatCurrency(r.gst_amount)}</td>
                    <td className="p-3 text-right font-bold">{formatCurrency(r.grand_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'pnl' && data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Net Sales (Excl. GST)</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(data.sales_net)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Net Purchases (Excl. GST)</div>
            <div className="text-xl font-bold text-slate-900 mt-1">{formatCurrency(data.purchases_net)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Gross Profit / Margin</div>
            <div className={`text-xl font-bold mt-1 ${Number(data.gross_profit) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
              {formatCurrency(data.gross_profit)}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Net GST Liability (Out - In)</div>
            <div className="text-xl font-bold text-blue-600 mt-1">{formatCurrency(data.net_gst_payable)}</div>
          </div>
        </div>
      ) : tab === 'outstanding' && data ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-semibold text-sm">Customer Receivables</div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left p-3">Customer</th><th className="text-right p-3">Balance Due</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.customers?.map((c) => (
                  <tr key={c.id}><td className="p-3 font-medium">{c.company_name || c.name}</td><td className="p-3 text-right font-bold text-red-600">{formatCurrency(c.outstanding_balance)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 font-semibold text-sm">Supplier Payables</div>
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr><th className="text-left p-3">Supplier</th><th className="text-right p-3">Payable</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.suppliers?.map((s) => (
                  <tr key={s.id}><td className="p-3 font-medium">{s.name}</td><td className="p-3 text-right font-bold text-amber-700">{formatCurrency(s.outstanding_balance)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : Array.isArray(data) ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  {tab === 'inventory' && <><th className="text-left p-3">SKU</th><th className="text-left p-3">Product</th><th className="text-right p-3">Available</th><th className="text-right p-3">Cost Value</th><th className="text-right p-3">Retail Value</th></>}
                  {tab === 'purchases' && <><th className="text-left p-3">PO #</th><th className="text-left p-3">Supplier</th><th className="text-left p-3">Date</th><th className="text-right p-3">Total</th><th className="text-right p-3">Status</th></>}
                  {tab === 'gst' && <><th className="text-left p-3">Invoice #</th><th className="text-left p-3">Customer</th><th className="text-right p-3">Taxable</th><th className="text-right p-3">CGST</th><th className="text-right p-3">SGST</th><th className="text-right p-3">IGST</th></>}
                  {tab === 'expenses' && <><th className="text-left p-3">Expense #</th><th className="text-left p-3">Date</th><th className="text-left p-3">Category</th><th className="text-left p-3">Title</th><th className="text-right p-3">Amount</th></>}
                  {tab === 'deliveries' && <><th className="text-left p-3">Tracking</th><th className="text-left p-3">Order #</th><th className="text-left p-3">Customer</th><th className="text-left p-3">Driver</th><th className="text-right p-3">Status</th></>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.map((row, idx) => (
                  <tr key={idx}>
                    {tab === 'inventory' && <><td className="p-3 font-mono">{row.sku}</td><td className="p-3 font-medium">{row.name}</td><td className="p-3 text-right">{formatNumber(row.available_stock)} {row.unit}</td><td className="p-3 text-right">{formatCurrency(row.cost_valuation)}</td><td className="p-3 text-right font-semibold">{formatCurrency(row.retail_valuation)}</td></>}
                    {tab === 'purchases' && <><td className="p-3 font-semibold">{row.po_number}</td><td className="p-3">{row.supplier_name}</td><td className="p-3">{formatDate(row.order_date)}</td><td className="p-3 text-right font-semibold">{formatCurrency(row.grand_total)}</td><td className="p-3 text-right"><Badge status={row.status} /></td></>}
                    {tab === 'gst' && <><td className="p-3 font-semibold">{row.invoice_number}</td><td className="p-3">{row.customer_name}</td><td className="p-3 text-right">{formatCurrency(row.subtotal)}</td><td className="p-3 text-right">{formatCurrency(row.cgst_amount)}</td><td className="p-3 text-right">{formatCurrency(row.sgst_amount)}</td><td className="p-3 text-right">{formatCurrency(row.igst_amount)}</td></>}
                    {tab === 'expenses' && <><td className="p-3 font-semibold text-blue-700">{row.expense_number}</td><td className="p-3">{formatDate(row.expense_date)}</td><td className="p-3">{row.category_name}</td><td className="p-3">{row.title}</td><td className="p-3 text-right font-semibold">{formatCurrency(row.amount)}</td></>}
                    {tab === 'deliveries' && <><td className="p-3 font-semibold">{row.tracking_number}</td><td className="p-3">{row.order_number}</td><td className="p-3">{row.customer_name}</td><td className="p-3">{row.driver_name || 'Unassigned'}</td><td className="p-3 text-right"><Badge status={row.status} /></td></>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
