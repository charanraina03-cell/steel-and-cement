import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  ShoppingBag,
  IndianRupee,
  Wallet,
  Package,
  Users,
  Building2,
  Boxes,
  Clock,
  AlertCircle,
  AlertTriangle,
  Truck,
  LineChart as LineChartIcon,
  PlusCircle,
  FileText,
  CreditCard,
  Search,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';
import { useAuth } from '../../context/AuthContext';

export default function DashboardPage() {
  const { user, hasPermission } = useAuth();
  const { showToast } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const isExecutive = ['super_admin', 'admin', 'manager'].includes(user?.role);

  useEffect(() => {
    api
      .get('/dashboard/overview')
      .then((res) => setData(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load dashboard'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  if (loading) return <Spinner label="Loading live MySQL dashboard..." />;
  if (!data) return null;

  const { kpis, dailySeries = [], monthlySeries = [], profitAnalysis = [], recentOrders = [], recentTransactions = [], lowStockAlerts = [], pendingDeliveries = [] } = data;

  // Staff Dashboard for sales_staff, inventory_staff, accountant, staff
  if (!isExecutive) {
    const staffActions = [
      { to: '/admin/orders', label: 'Sales Entry & Orders', desc: 'Create and manage customer sales orders', icon: PlusCircle, perm: 'orders.view', color: 'bg-blue-600 text-white' },
      { to: '/admin/customers', label: 'Customer Registration', desc: 'Register buyers & view payment history', icon: Users, perm: 'customers.view', color: 'bg-indigo-600 text-white' },
      { to: '/admin/products', label: 'Product Search', desc: 'Search steel & cement catalog & pricing', icon: Search, perm: 'products.view', color: 'bg-sky-600 text-white' },
      { to: '/admin/inventory', label: 'Stock Availability', desc: 'Check live warehouse & yard stock', icon: Boxes, perm: 'inventory.view', color: 'bg-emerald-600 text-white' },
      { to: '/admin/invoices', label: 'Invoice Generation', desc: 'Generate & print GST tax invoices', icon: FileText, perm: 'invoices.view', color: 'bg-blue-700 text-white' },
      { to: '/admin/payments', label: 'Payment Entry', desc: 'Record Cash, UPI, Bank & Credit receipts', icon: CreditCard, perm: 'payments.view', color: 'bg-teal-600 text-white' },
    ].filter((a) => hasPermission(a.perm));

    return (
      <div className="space-y-6">
        <PageHeader
          title={`Staff Workspace · ${user?.name}`}
          subtitle={`Role: ${String(user?.role || '').replace('_', ' ').toUpperCase()} — Showing modules enabled by your permissions`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Total Sales</div>
            <div className="text-xl font-bold text-blue-700 mt-1 tabular-nums">{formatCurrency(kpis.totalSales)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Pending Orders</div>
            <div className="text-xl font-bold text-amber-600 mt-1 tabular-nums">{formatNumber(kpis.pendingOrders)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Available Stock</div>
            <div className="text-xl font-bold text-emerald-700 mt-1 tabular-nums">{formatNumber(kpis.availableStock)} Units</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <div className="text-xs font-medium text-slate-500">Low Stock Alerts</div>
            <div className="text-xl font-bold text-rose-600 mt-1 tabular-nums">{formatNumber(kpis.lowStockProducts)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {staffActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.to}
                to={act.to}
                className="bg-white rounded-2xl border border-slate-200 p-5 hover:border-blue-400 hover:shadow-md transition-all flex items-start gap-4"
              >
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${act.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900">{act.label}</h3>
                  <p className="text-xs text-slate-500 mt-1">{act.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>

        {/* Daily Sales Summary Chart */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Daily Sales Summary (Last 14 Days)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Bar dataKey="sales" name="Daily Sales" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    );
  }

  const kpiCards = [
    { label: 'Total Sales', value: formatCurrency(kpis.totalSales), icon: TrendingUp, color: 'text-blue-700 bg-blue-50' },
    { label: 'Total Purchases', value: formatCurrency(kpis.totalPurchases), icon: ShoppingBag, color: 'text-indigo-700 bg-indigo-50' },
    { label: 'Total Revenue', value: formatCurrency(kpis.totalRevenue), icon: IndianRupee, color: 'text-emerald-700 bg-emerald-50' },
    { label: 'Total Expenses', value: formatCurrency(kpis.totalExpenses), icon: Wallet, color: 'text-amber-700 bg-amber-50' },
    { label: 'Total Profit', value: formatCurrency(kpis.totalProfit), icon: LineChartIcon, color: kpis.totalProfit >= 0 ? 'text-blue-800 bg-blue-100' : 'text-rose-700 bg-rose-50' },
    { label: 'Total Customers', value: formatNumber(kpis.totalCustomers), icon: Users, color: 'text-sky-700 bg-sky-50' },
    { label: 'Total Suppliers', value: formatNumber(kpis.totalSuppliers), icon: Building2, color: 'text-cyan-700 bg-cyan-50' },
    { label: 'Total Products', value: formatNumber(kpis.totalProducts), icon: Package, color: 'text-slate-700 bg-slate-100' },
    { label: 'Low Stock Products', value: formatNumber(kpis.lowStockProducts), icon: AlertTriangle, color: 'text-rose-700 bg-rose-50' },
    { label: 'Pending Orders', value: formatNumber(kpis.pendingOrders), icon: Clock, color: 'text-orange-700 bg-orange-50' },
    { label: 'Outstanding Payments', value: formatCurrency(kpis.outstandingPayments), icon: AlertCircle, color: 'text-red-700 bg-red-50' },
    { label: 'Available Stock', value: `${formatNumber(kpis.availableStock)} Units`, icon: Boxes, color: 'text-emerald-700 bg-emerald-50' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Executive Admin Dashboard"
        subtitle="Real-time Steel & Cement Distributor ERP metrics from MySQL"
        actions={
          <>
            <Link to="/admin/orders" className="px-4 py-2 text-sm font-medium bg-white border border-slate-200 text-slate-700 rounded-xl hover:bg-slate-50">
              + New Sales Order
            </Link>
            <Link to="/admin/purchases" className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 shadow-xs">
              + New Purchase Order
            </Link>
          </>
        }
      />

      {/* 12 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs hover:shadow-md hover:border-blue-200 transition-all">
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="text-base font-bold text-slate-900 tabular-nums truncate">{card.value}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1: Daily Sales & Purchase vs Sales */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Daily Sales Chart (Last 14 Days)</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={dailySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Area type="monotone" dataKey="sales" name="Daily Sales" stroke="#2563eb" fill="#dbeafe" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Monthly Purchase vs Sales</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
                <Bar dataKey="sales" name="Sales" fill="#2563eb" radius={[6, 6, 0, 0]} />
                <Bar dataKey="purchases" name="Purchases" fill="#94a3b8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2: Monthly Sales & Profit Analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Monthly Sales &amp; Revenue Trend</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
                <Line type="monotone" dataKey="sales" name="Sales" stroke="#1d4ed8" strokeWidth={2.5} dot={{ r: 4 }} />
                <Line type="monotone" dataKey="revenue" name="Collections" stroke="#10b981" strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <h2 className="text-sm font-bold text-slate-900 mb-4">Monthly Profit Analysis</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={profitAnalysis}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend />
                <Bar dataKey="profit" name="Gross Profit" fill="#0284c7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Tables Row: Recent Orders, Recent Transactions, Low Stock Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Orders</h3>
            <Link to="/admin/orders" className="text-xs font-semibold text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentOrders.map((o) => (
              <div key={o.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-800">{o.order_number}</div>
                  <div className="text-slate-500">{o.customer_name}</div>
                </div>
                <div className="text-right">
                  <div className="font-bold text-slate-900 tabular-nums">{formatCurrency(o.grand_total)}</div>
                  <Badge status={o.status} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900">Recent Transactions</h3>
            <Link to="/admin/payments" className="text-xs font-semibold text-blue-600 hover:underline">View all</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentTransactions.map((t) => (
              <div key={t.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-800">{t.receipt_number}</div>
                  <div className="text-slate-500">{t.party_name} · {formatDate(t.payment_date)}</div>
                </div>
                <div className="text-right">
                  <div className={`font-bold tabular-nums ${t.party_type === 'customer' ? 'text-emerald-600' : 'text-amber-600'}`}>
                    {t.party_type === 'customer' ? '+' : '-'}{formatCurrency(t.amount)}
                  </div>
                  <span className="text-[11px] uppercase text-slate-400">{t.payment_mode}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-500" />
              Low-Stock Alerts
            </h3>
            <Link to="/admin/inventory" className="text-xs font-semibold text-blue-600 hover:underline">Restock</Link>
          </div>
          <div className="divide-y divide-slate-100">
            {lowStockAlerts.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">All products are well stocked</div>
            ) : (
              lowStockAlerts.map((p) => (
                <div key={p.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="truncate pr-2">
                    <div className="font-semibold text-slate-800 truncate">{p.name}</div>
                    <div className="text-slate-400">Min: {p.min_stock_level} {p.unit}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 font-bold shrink-0">
                    {p.available_stock} {p.unit}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Pending Deliveries Strip */}
      {pendingDeliveries.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" />
              Active Deliveries
            </h3>
            <Link to="/admin/deliveries" className="text-xs font-semibold text-blue-600 hover:underline">Manage Deliveries</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {pendingDeliveries.slice(0, 3).map((d) => (
              <div key={d.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                <div>
                  <div className="font-semibold text-slate-900">{d.order_number} · {d.customer_name}</div>
                  <div className="text-slate-500">{d.city || 'Local'} · {d.driver_name || 'Unassigned'}</div>
                </div>
                <Badge status={d.status} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
