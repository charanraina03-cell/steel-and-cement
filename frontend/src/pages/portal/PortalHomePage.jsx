import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Truck, Layers, Package } from 'lucide-react';
import api from '../../api/client';
import { formatCurrency, formatNumber } from '../../utils/format';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';

export default function PortalHomePage() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const { addItem } = useCart();
  const { showToast } = useToast();

  useEffect(() => {
    api.get('/portal/catalog').then((res) => {
      setProducts(res.data.data.products.slice(0, 6));
      setCategories(res.data.data.categories);
    }).catch(() => {});
  }, []);

  return (
    <div className="space-y-10">
      {/* Hero */}
      <section className="bg-navy-900 text-white rounded-3xl p-8 sm:p-12 flex flex-col lg:flex-row items-center justify-between gap-8">
        <div className="max-w-xl space-y-4">
          <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-teal-500/20 text-teal-300 border border-teal-400/30">
            Authorized Steel &amp; Cement Distributor
          </span>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
            Direct Mill-Grade Steel &amp; Cement for Your Construction Projects
          </h1>
          <p className="text-slate-300 text-sm sm:text-base">
            Check real-time warehouse stock, place bulk or site orders online, and download GST-compliant tax invoices instantly.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/portal/catalog"
              className="inline-flex items-center gap-2 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <span>Browse Full Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              to="/portal/orders"
              className="inline-flex items-center gap-2 px-5 py-3 bg-white/10 hover:bg-white/15 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              Track My Orders
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3 w-full lg:w-72 shrink-0">
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-teal-400 shrink-0" />
            <div><div className="text-xs font-bold">100% GST Compliant</div><div className="text-[11px] text-slate-400">CGST / SGST / IGST Invoices</div></div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3">
            <Layers className="w-6 h-6 text-blue-400 shrink-0" />
            <div><div className="text-xs font-bold">Live Stock Sync</div><div className="text-[11px] text-slate-400">Real-time warehouse availability</div></div>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-2xl p-4 flex items-center gap-3">
            <Truck className="w-6 h-6 text-emerald-400 shrink-0" />
            <div><div className="text-xs font-bold">Fleet Dispatch</div><div className="text-[11px] text-slate-400">Direct site delivery tracking</div></div>
          </div>
        </div>
      </section>

      {/* Categories */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Shop by Category</h2>
          <Link to="/portal/catalog" className="text-xs font-semibold text-blue-600 hover:underline">View All &rarr;</Link>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              to={`/portal/catalog?category_id=${cat.id}`}
              className="bg-white rounded-2xl border border-slate-200 p-4 hover:border-blue-500 hover:shadow-sm transition-all"
            >
              <Badge color={cat.material_type === 'steel' ? 'blue' : 'teal'}>{cat.material_type}</Badge>
              <div className="text-sm font-bold text-slate-900 mt-2">{cat.name}</div>
            </Link>
          ))}
        </div>
      </section>

      {/* Featured Products */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">Featured Materials</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between hover:shadow-sm transition-shadow">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge color={p.material_type === 'steel' ? 'blue' : 'teal'}>{p.category_name}</Badge>
                  <Badge color={Number(p.available_stock) > 0 ? 'green' : 'red'}>
                    {Number(p.available_stock) > 0 ? `${formatNumber(p.available_stock)} ${p.unit} in stock` : 'Out of stock'}
                  </Badge>
                </div>
                <Link to={`/portal/catalog/${p.id}`} className="block group">
                  <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-600">{p.name}</h3>
                </Link>
                <div className="text-xs text-slate-500 mt-1">{p.brand} &bull; {p.size_grade || 'Standard'}</div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <div className="text-lg font-bold text-slate-900">{formatCurrency(p.selling_price)}</div>
                  <div className="text-[11px] text-slate-500">per {p.unit} (+{p.gst_percent}% GST)</div>
                </div>
                <button
                  disabled={Number(p.available_stock) <= 0}
                  onClick={() => { addItem(p, 1); showToast(`${p.name} added to cart`); }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-xl disabled:opacity-40"
                >
                  <Package className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
