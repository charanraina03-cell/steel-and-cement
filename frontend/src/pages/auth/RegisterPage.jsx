import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HardHat } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { getErrorMessage } from '../../api/client';

export default function RegisterPage() {
  const { register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    company_name: '',
    email: '',
    phone: '',
    password: '',
    gstin: '',
    address: '',
    city: '',
    state_name: 'Maharashtra',
    state_code: '27',
    pincode: '',
  });

  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await register(form);
      showToast('Account created! Welcome to Apex Steel & Cement.');
      navigate('/portal');
    } catch (err) {
      showToast(getErrorMessage(err, 'Registration failed'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-sm p-8">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-10 h-10 rounded-xl bg-navy-900 flex items-center justify-center">
            <HardHat className="w-5 h-5 text-teal-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Customer Portal Registration</h1>
            <p className="text-xs text-slate-500">Order TMT steel &amp; cement directly with live stock &amp; GST billing</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name *</label>
            <input name="name" required value={form.name} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Company / Firm Name</label>
            <input name="company_name" value={form.company_name} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email *</label>
            <input name="email" type="email" required value={form.email} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Phone *</label>
            <input name="phone" required value={form.phone} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password *</label>
            <input name="password" type="password" minLength={6} required value={form.password} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GSTIN (Optional)</label>
            <input name="gstin" value={form.gstin} onChange={handleChange} placeholder="27AABCP9876K1Z1" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Delivery Address</label>
            <input name="address" value={form.address} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
            <input name="city" value={form.city} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">State Code</label>
              <input name="state_code" value={form.state_code} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Pincode</label>
              <input name="pincode" value={form.pincode} onChange={handleChange} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          </div>

          <div className="sm:col-span-2 pt-2 flex items-center justify-between">
            <Link to="/login" className="text-sm text-slate-500 hover:text-slate-800">
              Already have an account? Sign In
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-xl disabled:opacity-50"
            >
              {submitting ? 'Creating Account...' : 'Register'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
