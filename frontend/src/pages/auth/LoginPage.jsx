import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HardHat, Lock, Mail, ArrowRight, Shield, ShoppingBag } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../api/client';

export default function LoginPage({ portalType = 'customer' }) {
  const isAdmin = portalType === 'admin';
  const { login, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      if (isAdmin && user.role === 'customer') {
        logout();
        showToast('Customer accounts must sign in via the Customer Portal login.', 'error');
        return;
      }
      if (!isAdmin && user.role !== 'customer') {
        logout();
        showToast('Admin/Staff accounts must sign in via the Admin ERP login.', 'error');
        return;
      }

      showToast(`Welcome back, ${user.name}`);
      if (user.role === 'customer') navigate('/portal');
      else if (user.role === 'delivery') navigate('/admin/deliveries');
      else navigate('/admin/dashboard');
    } catch (err) {
      showToast(getErrorMessage(err, 'Login failed'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-slate-50">
      <div
        className={`hidden lg:flex lg:w-1/2 text-white p-12 flex-col justify-between ${
          isAdmin ? 'bg-navy-900' : 'bg-slate-900'
        }`}
      >
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
            <HardHat className="w-6 h-6 text-teal-400" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Apex Steel &amp; Cement</div>
            <div className="text-xs text-slate-400">
              {isAdmin ? 'Enterprise Distributor ERP' : 'B2B Customer Ordering Portal'}
            </div>
          </div>
        </div>

        <div className="max-w-md space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-teal-300">
            {isAdmin ? <Shield className="w-3.5 h-3.5" /> : <ShoppingBag className="w-3.5 h-3.5" />}
            {isAdmin ? 'Admin & Operations Portal' : 'Customer Portal'}
          </div>
          <h1 className="text-3xl font-bold leading-tight">
            {isAdmin
              ? 'Enterprise Inventory, GST Billing & Distribution Control'
              : 'Direct Mill-Grade Steel & Cement Ordering'}
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            {isAdmin
              ? 'Manage TMT bars, structural steel, and cement stock in real time with transactional inventory protection, automated CGST/SGST/IGST invoicing, and fleet dispatch tracking.'
              : 'Browse live warehouse stock, place online orders, track deliveries, and download GST-compliant tax invoices.'}
          </p>
        </div>

        <div className="text-xs text-slate-400">Secured with JWT &amp; Role-Based Access Control</div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <div className="mb-6">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold mb-3 bg-slate-100 text-slate-700">
              {isAdmin ? <Shield className="w-3.5 h-3.5 text-blue-600" /> : <ShoppingBag className="w-3.5 h-3.5 text-teal-600" />}
              {isAdmin ? 'Admin & Staff ERP' : 'Customer Portal'}
            </div>
            <h2 className="text-2xl font-bold text-slate-900">
              {isAdmin ? 'Admin ERP Sign In' : 'Customer Sign In'}
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              {isAdmin
                ? 'Authorized Admin, Manager, Staff, and Delivery personnel only'
                : 'Sign in to place orders, track deliveries & pay invoices'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={isAdmin ? 'admin@company.in' : 'you@company.in'}
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              <span>{submitting ? 'Signing in...' : isAdmin ? 'Sign In to Admin ERP' : 'Sign In to Portal'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {!isAdmin && (
            <>
              <div className="mt-6 text-center text-sm text-slate-500">
                New customer?{' '}
                <Link to="/register" className="text-blue-600 font-semibold hover:underline">
                  Create a Portal Account
                </Link>
              </div>
              <div className="mt-2 text-center">
                <Link to="/portal" className="text-xs text-slate-500 hover:text-slate-800">
                  Browse Customer Catalog &rarr;
                </Link>
              </div>
            </>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            {isAdmin ? (
              <Link to="/portal/login" className="text-xs font-medium text-blue-600 hover:underline">
                Customer? Go to Customer Portal Login &rarr;
              </Link>
            ) : (
              <Link to="/admin/login" className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline">
                Admin / Staff? Go to Admin ERP Login &rarr;
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
