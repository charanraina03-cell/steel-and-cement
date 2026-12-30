import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Tags,
  Boxes,
  ShoppingBag,
  Building2,
  Users,
  ClipboardList,
  FileText,
  CreditCard,
  Truck,
  BarChart3,
  UserCog,
  Settings,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ExternalLink,
  HardHat,
  Search,
  Bell,
  Receipt,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/client';
import { formatCurrency } from '../../utils/format';

const navGroups = [
  {
    id: 'overview',
    label: 'Overview',
    items: [
      { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'dashboard.view' },
    ],
  },
  {
    id: 'catalog',
    label: 'Catalog & Inventory',
    expandable: true,
    items: [
      { to: '/admin/products', label: 'Products', icon: Package, perm: 'products.view' },
      { to: '/admin/categories', label: 'Categories', icon: Tags, perm: 'products.view' },
      { to: '/admin/inventory', label: 'Inventory & Warehouses', icon: Boxes, perm: 'inventory.view' },
    ],
  },
  {
    id: 'procurement',
    label: 'Procurement',
    expandable: true,
    items: [
      { to: '/admin/purchases', label: 'Purchases', icon: ShoppingBag, perm: 'purchases.view' },
      { to: '/admin/suppliers', label: 'Suppliers', icon: Building2, perm: 'suppliers.view' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales, Billing & Returns',
    expandable: true,
    items: [
      { to: '/admin/customers', label: 'Customers', icon: Users, perm: 'customers.view' },
      { to: '/admin/orders', label: 'Sales Orders', icon: ClipboardList, perm: 'orders.view' },
      { to: '/admin/invoices', label: 'GST Invoices', icon: FileText, perm: 'invoices.view' },
      { to: '/admin/payments', label: 'Payments', icon: CreditCard, perm: 'payments.view' },
      { to: '/admin/returns', label: 'Returns', icon: RotateCcw, perm: 'returns.view' },
    ],
  },
  {
    id: 'finance',
    label: 'Expenses & Logistics',
    expandable: true,
    items: [
      { to: '/admin/expenses', label: 'Expenses', icon: Receipt, perm: 'expenses.view' },
      { to: '/admin/deliveries', label: 'Deliveries', icon: Truck, perm: 'deliveries.view' },
      { to: '/admin/reports', label: 'Reports & Analytics', icon: BarChart3, perm: 'reports.view' },
    ],
  },
  {
    id: 'admin',
    label: 'Administration',
    expandable: true,
    items: [
      { to: '/admin/staff', label: 'Staff & Permissions', icon: UserCog, perm: 'staff.manage' },
      { to: '/admin/audit-logs', label: 'Audit Trail', icon: ShieldCheck, perm: 'audit.view' },
      { to: '/admin/settings', label: 'Settings & Backup', icon: Settings, perm: 'settings.manage' },
    ],
  },
];

export default function AdminLayout() {
  const { user, logout, hasPermission } = useAuth();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState({
    overview: true,
    catalog: true,
    procurement: true,
    sales: true,
    finance: true,
    admin: true,
  });

  // Global search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);

  // Low stock alerts + confirmation notifications bell state
  const [alerts, setAlerts] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [alertsOpen, setAlertsOpen] = useState(false);

  const loadNotifications = () => {
    api
      .get('/notifications')
      .then((res) => {
        setNotifications(res.data.data?.items || []);
        setUnreadCount(res.data.data?.unreadCount || 0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (hasPermission('inventory.view')) {
      api
        .get('/inventory?low_stock=true')
        .then((res) => setAlerts(res.data.data?.items || []))
        .catch(() => {});
    }
    loadNotifications();
    window.addEventListener('dms:notifications-updated', loadNotifications);
    const timer = setInterval(loadNotifications, 15000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('dms:notifications-updated', loadNotifications);
    };
  }, [user?.id]);

  useEffect(() => {
    const handler = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(() => {
      api
        .get(`/search?q=${encodeURIComponent(q)}`)
        .then((res) => {
          setSearchResults(res.data.data);
          setSearchOpen(true);
        })
        .catch(() => {});
    }, 220);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const toggleGroup = (id) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full bg-gradient-to-b from-blue-950 via-blue-900 to-slate-900 text-blue-100 select-none">
      <div className="flex items-center justify-between h-16 px-4 border-b border-blue-800/60 shrink-0">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="w-9 h-9 rounded-xl bg-blue-500/25 border border-blue-400/40 flex items-center justify-center shrink-0 shadow-inner">
            <HardHat className="w-5 h-5 text-blue-200" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="truncate">
              <div className="text-sm font-bold text-white tracking-tight">Apex Steel &amp; Cement</div>
              <div className="text-[11px] text-blue-300">Distributor ERP</div>
            </div>
          )}
        </div>
        {isMobile ? (
          <button onClick={() => setMobileOpen(false)} className="p-1.5 text-blue-300 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:flex p-1.5 rounded-lg text-blue-300 hover:text-white hover:bg-white/10 transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((item) => hasPermission(item.perm));
          if (visibleItems.length === 0) return null;
          const isOpen = openGroups[group.id];

          return (
            <div key={group.id}>
              {(!collapsed || isMobile) && group.expandable ? (
                <button
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-300/80 hover:text-white"
                >
                  <span>{group.label}</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? '' : '-rotate-90'}`} />
                </button>
              ) : null}

              {(isOpen || collapsed) && (
                <div className="space-y-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        onClick={() => isMobile && setMobileOpen(false)}
                        className={({ isActive }) =>
                          `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                            isActive
                              ? 'bg-blue-600 text-white shadow-sm shadow-blue-950/50'
                              : 'text-blue-100/85 hover:text-white hover:bg-white/10'
                          }`
                        }
                        title={collapsed ? item.label : undefined}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                      </NavLink>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className="p-3 border-t border-blue-800/60 shrink-0 space-y-2">
        <NavLink
          to="/portal"
          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-blue-200 hover:text-white hover:bg-white/10 transition-colors"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Customer Portal</span>}
        </NavLink>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          {(!collapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  const hasSearchItems =
    searchResults &&
    (searchResults.products.length > 0 ||
      searchResults.customers.length > 0 ||
      searchResults.suppliers.length > 0 ||
      searchResults.orders.length > 0 ||
      searchResults.invoices.length > 0);

  return (
    <div className="min-h-screen flex bg-slate-100 text-slate-900">
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 no-print ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className="sticky top-0 h-screen">
          <SidebarContent />
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[85vw] h-full z-10">
            <SidebarContent isMobile />
          </div>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 lg:px-6 flex items-center justify-between gap-4 shadow-2xs no-print">
          <div className="flex items-center gap-3 flex-1 max-w-xl">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Global Search */}
            <div ref={searchRef} className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => searchResults && setSearchOpen(true)}
                placeholder="Global search: products, customers, suppliers, orders, invoices..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 focus:bg-white transition-all"
              />
              {searchOpen && searchResults && (
                <div className="absolute left-0 right-0 mt-2 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 max-h-96 overflow-y-auto p-3 space-y-3">
                  {!hasSearchItems ? (
                    <div className="text-xs text-slate-500 text-center py-4">No matching records found</div>
                  ) : (
                    <>
                      {searchResults.products.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-slate-400 px-2 mb-1">Products</div>
                          {searchResults.products.map((p) => (
                            <button
                              key={`p-${p.id}`}
                              onClick={() => { setSearchOpen(false); navigate('/admin/products'); }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-slate-800">{p.name} ({p.sku})</span>
                              <span className="text-blue-600 font-semibold">{p.current_stock} {p.unit}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.customers.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-slate-400 px-2 mb-1">Customers</div>
                          {searchResults.customers.map((c) => (
                            <button
                              key={`c-${c.id}`}
                              onClick={() => { setSearchOpen(false); navigate('/admin/customers'); }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-slate-800">{c.name} {c.company_name ? `· ${c.company_name}` : ''}</span>
                              <span className="text-slate-500">{c.phone}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.orders.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-slate-400 px-2 mb-1">Sales Orders</div>
                          {searchResults.orders.map((o) => (
                            <button
                              key={`o-${o.id}`}
                              onClick={() => { setSearchOpen(false); navigate('/admin/orders'); }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-slate-800">{o.order_number} · {o.customer_name}</span>
                              <span className="text-blue-600 font-semibold">{formatCurrency(o.grand_total)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                      {searchResults.invoices.length > 0 && (
                        <div>
                          <div className="text-[11px] font-semibold uppercase text-slate-400 px-2 mb-1">Invoices</div>
                          {searchResults.invoices.map((i) => (
                            <button
                              key={`i-${i.id}`}
                              onClick={() => { setSearchOpen(false); navigate('/admin/invoices'); }}
                              className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-blue-50 flex items-center justify-between text-xs"
                            >
                              <span className="font-medium text-slate-800">{i.invoice_number} · {i.customer_name}</span>
                              <span className="text-emerald-600 font-semibold">{formatCurrency(i.grand_total)}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Notifications & Low Stock Bell */}
            <div className="relative">
              <button
                onClick={() => setAlertsOpen((o) => !o)}
                className="relative p-2 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 hover:bg-blue-50 hover:text-blue-700 transition-colors"
                title="Notifications & Alerts"
              >
                <Bell className="w-4 h-4" />
                {(unreadCount + alerts.length) > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {unreadCount + alerts.length}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-3 space-y-3">
                  <div>
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <Bell className="w-3.5 h-3.5 text-blue-600" />
                        Order &amp; Payment Notifications
                      </span>
                      {unreadCount > 0 && (
                        <button
                          onClick={() => {
                            api.post('/notifications/read-all').then(loadNotifications).catch(() => {});
                          }}
                          className="text-[11px] font-semibold text-blue-600 hover:underline"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-48 overflow-y-auto divide-y divide-slate-100 mt-1">
                      {notifications.length === 0 ? (
                        <div className="py-3 text-center text-xs text-slate-400">No recent notifications</div>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <button
                            key={n.id}
                            onClick={() => {
                              if (!n.is_read) api.patch(`/notifications/${n.id}/read`).then(loadNotifications).catch(() => {});
                              setAlertsOpen(false);
                              if (n.reference_type === 'payment') navigate('/admin/payments');
                              else if (n.reference_type === 'sales_order') navigate('/admin/orders');
                            }}
                            className={`w-full text-left py-2 px-1.5 rounded-lg hover:bg-slate-50 transition-colors ${!n.is_read ? 'bg-blue-50/50' : ''}`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 truncate">{n.title}</span>
                              {!n.is_read && <span className="w-2 h-2 rounded-full bg-blue-600 shrink-0" />}
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">{n.message}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                      <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-500" />
                        Low Stock Alerts
                      </span>
                      <button onClick={() => { setAlertsOpen(false); navigate('/admin/inventory'); }} className="text-[11px] font-semibold text-blue-600 hover:underline">
                        View All
                      </button>
                    </div>
                    <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 mt-1">
                      {alerts.length === 0 ? (
                        <div className="py-3 text-center text-xs text-slate-400">All products are above minimum stock</div>
                      ) : (
                        alerts.slice(0, 4).map((item) => (
                          <div key={item.id} className="py-2 flex items-center justify-between text-xs">
                            <div className="truncate pr-2">
                              <div className="font-medium text-slate-800 truncate">{item.name}</div>
                              <div className="text-[11px] text-slate-400">Min: {item.min_stock_level} {item.unit}</div>
                            </div>
                            <span className="font-bold text-rose-600 shrink-0">{item.available_stock} {item.unit}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="text-right hidden sm:block">
              <div className="text-xs font-semibold text-slate-900">{user?.name}</div>
              <div className="text-[11px] text-blue-600 font-medium capitalize">{String(user?.role || '').replace('_', ' ')}</div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white font-bold text-sm flex items-center justify-center shadow-xs">
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
