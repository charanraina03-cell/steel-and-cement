import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { ToastProvider } from './context/ToastContext';
import ProtectedRoute from './components/ProtectedRoute';
import AdminLayout from './components/layout/AdminLayout';
import PortalLayout from './components/layout/PortalLayout';

import LoginPage from './pages/auth/LoginPage';
import RegisterPage from './pages/auth/RegisterPage';

import DashboardPage from './pages/admin/DashboardPage';
import ProductsPage from './pages/admin/ProductsPage';
import CategoriesPage from './pages/admin/CategoriesPage';
import InventoryPage from './pages/admin/InventoryPage';
import PurchasesPage from './pages/admin/PurchasesPage';
import SuppliersPage from './pages/admin/SuppliersPage';
import CustomersPage from './pages/admin/CustomersPage';
import SalesOrdersPage from './pages/admin/SalesOrdersPage';
import InvoicesPage from './pages/admin/InvoicesPage';
import PaymentsPage from './pages/admin/PaymentsPage';
import DeliveriesPage from './pages/admin/DeliveriesPage';
import ReportsPage from './pages/admin/ReportsPage';
import StaffPage from './pages/admin/StaffPage';
import SettingsPage from './pages/admin/SettingsPage';
import ExpensesPage from './pages/admin/ExpensesPage';
import ReturnsPage from './pages/admin/ReturnsPage';
import AuditLogsPage from './pages/admin/AuditLogsPage';

import PortalHomePage from './pages/portal/PortalHomePage';
import PortalCatalogPage from './pages/portal/PortalCatalogPage';
import PortalProductDetailPage from './pages/portal/PortalProductDetailPage';
import PortalCartPage from './pages/portal/PortalCartPage';
import PortalOrdersPage from './pages/portal/PortalOrdersPage';
import PortalInvoicesPage from './pages/portal/PortalInvoicesPage';
import PortalPaymentsPage from './pages/portal/PortalPaymentsPage';
import PortalProfilePage from './pages/portal/PortalProfilePage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <CartProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<Navigate to="/portal/login" replace />} />
              <Route path="/login" element={<LoginPage portalType="customer" />} />
              <Route path="/portal/login" element={<LoginPage portalType="customer" />} />
              <Route path="/admin/login" element={<LoginPage portalType="admin" />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Admin ERP Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['super_admin', 'admin', 'manager', 'sales_staff', 'inventory_staff', 'accountant', 'staff', 'delivery']}>
                    <AdminLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="dashboard" replace />} />
                <Route path="dashboard" element={<ProtectedRoute requiredPermission="dashboard.view"><DashboardPage /></ProtectedRoute>} />
                <Route path="products" element={<ProtectedRoute requiredPermission="products.view"><ProductsPage /></ProtectedRoute>} />
                <Route path="categories" element={<ProtectedRoute requiredPermission="products.view"><CategoriesPage /></ProtectedRoute>} />
                <Route path="inventory" element={<ProtectedRoute requiredPermission="inventory.view"><InventoryPage /></ProtectedRoute>} />
                <Route path="purchases" element={<ProtectedRoute requiredPermission="purchases.view"><PurchasesPage /></ProtectedRoute>} />
                <Route path="suppliers" element={<ProtectedRoute requiredPermission="suppliers.view"><SuppliersPage /></ProtectedRoute>} />
                <Route path="customers" element={<ProtectedRoute requiredPermission="customers.view"><CustomersPage /></ProtectedRoute>} />
                <Route path="orders" element={<ProtectedRoute requiredPermission="orders.view"><SalesOrdersPage /></ProtectedRoute>} />
                <Route path="invoices" element={<ProtectedRoute requiredPermission="invoices.view"><InvoicesPage /></ProtectedRoute>} />
                <Route path="payments" element={<ProtectedRoute requiredPermission="payments.view"><PaymentsPage /></ProtectedRoute>} />
                <Route path="returns" element={<ProtectedRoute requiredPermission="returns.view"><ReturnsPage /></ProtectedRoute>} />
                <Route path="expenses" element={<ProtectedRoute requiredPermission="expenses.view"><ExpensesPage /></ProtectedRoute>} />
                <Route path="deliveries" element={<ProtectedRoute requiredPermission="deliveries.view"><DeliveriesPage /></ProtectedRoute>} />
                <Route path="reports" element={<ProtectedRoute requiredPermission="reports.view"><ReportsPage /></ProtectedRoute>} />
                <Route path="staff" element={<ProtectedRoute requiredPermission="staff.manage"><StaffPage /></ProtectedRoute>} />
                <Route path="audit-logs" element={<ProtectedRoute requiredPermission="audit.view"><AuditLogsPage /></ProtectedRoute>} />
                <Route path="settings" element={<ProtectedRoute requiredPermission="settings.manage"><SettingsPage /></ProtectedRoute>} />
              </Route>

              {/* Customer Online Portal */}
              <Route path="/portal" element={<PortalLayout />}>
                <Route index element={<PortalHomePage />} />
                <Route path="catalog" element={<PortalCatalogPage />} />
                <Route path="catalog/:id" element={<PortalProductDetailPage />} />
                <Route path="cart" element={<PortalCartPage />} />
                <Route path="orders" element={<ProtectedRoute allowedRoles={['customer']}><PortalOrdersPage /></ProtectedRoute>} />
                <Route path="invoices" element={<ProtectedRoute allowedRoles={['customer']}><PortalInvoicesPage /></ProtectedRoute>} />
                <Route path="payments" element={<ProtectedRoute allowedRoles={['customer']}><PortalPaymentsPage /></ProtectedRoute>} />
                <Route path="profile" element={<ProtectedRoute allowedRoles={['customer']}><PortalProfilePage /></ProtectedRoute>} />
              </Route>

              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </CartProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
