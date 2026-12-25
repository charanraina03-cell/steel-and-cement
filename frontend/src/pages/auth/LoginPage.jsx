import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HardHat, Lock, Mail, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../api/client';

const demoAccounts = [
  { label: 'Admin', email: 'admin@apexsteel.in', password: 'Password@123' },
  { label: 'Manager', email: 'manager@apexsteel.in', password: 'Password@123' },
  { label: 'Staff', email: 'staff@apexsteel.in', password: 'Password@123' },
  { label: 'Delivery', email: 'driver@apexsteel.in', password: 'Password@123' },
  { label: 'Customer', email: 'customer@builder.in', password: 'Password@123' },
];

export default function LoginPage() {
  const { login } = useAuth();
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
      <div className="hidden lg:flex lg:w-1/2 bg-navy-900 text-white p-12 flex-col justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
            <HardHat className="w-6 h-6 text-teal-400" />
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight">Apex Steel &amp; Cement</div>
            <div className="text-xs text-slate-400">Distributor Management System</div>
          </div>
        </div>

        <div className="max-w-md space-y-4">
          <h1 className="text-3xl font-bold leading-tight">
            Enterprise Inventory, GST Billing &amp; Distribution Control
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Manage TMT bars, structural steel, and cement stock in real time with transactional inventory protection, automated CGST/SGST/IGST invoicing, fleet dispatch tracking, and a dedicated B2B customer portal.
          </p>
        </div>

        <div className="text-xs text-slate-400">
          Secured with JWT &amp; Role-Based Access Control
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-slate-900">Sign in to your account</h2>
            <p className="text-sm text-slate-500 mt-1">Access the Admin ERP or Customer Portal</p>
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
                  placeholder="you@company.in"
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
              <span>{submitting ? 'Signing in...' : 'Sign In'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Quick-Fill Seeded Accounts
            </div>
            <div className="flex flex-wrap gap-1.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.label}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.password);
                  }}
                  className="px-2.5 py-1 text-xs font-medium rounded-lg bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 transition-colors"
                >
                  {acc.label}
                </button>
              ))}
            </div>
          </div>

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
        </div>
      </div>
    </div>
  );
}
