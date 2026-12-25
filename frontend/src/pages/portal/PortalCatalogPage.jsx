import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, ShoppingCart, Package } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatNumber } from '../../utils/format';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';

export default function PortalCatalogPage() {
  const [searchParams] = useSearchParams();
  const { addItem } = useCart();
  const { showToast } = useToast();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [materialType, setMaterialType] = useState('');
  const [categoryId, setCategoryId] = useState(searchParams.get('category_id') || '');
  const [sort, setSort] = useState('name_asc');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/portal/catalog', {
        params: {
          search: search || undefined,
          material_type: materialType || undefined,
          category_id: categoryId || undefined,
          sort,
        },
      });
      setProducts(res.data.data.products);
      setCategories(res.data.data.categories);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load catalog'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, materialType, categoryId, sort, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Steel &amp; Cement Catalog</h1>
        <p className="text-sm text-slate-500">Live warehouse availability and transparent GST pricing</p>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products, brands..." className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <select value={materialType} onChange={(e) => setMaterialType(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Materials</option>
          <option value="steel">Steel</option>
          <option value="cement">Cement</option>
        </select>
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="name_asc">Name (A-Z)</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {products.map((p) => (
            <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge color={p.material_type === 'steel' ? 'blue' : 'teal'}>{p.category_name}</Badge>
                  <Badge color={Number(p.available_stock) > 0 ? 'green' : 'red'}>
                    {formatNumber(p.available_stock)} {p.unit} available
                  </Badge>
                </div>
                <div className="h-36 bg-slate-50 rounded-xl mb-4 flex items-center justify-center overflow-hidden border border-slate-100">
                  {p.image_url ? (
                    <img src={p.image_url} alt={p.name} className="h-full w-full object-cover" />
                  ) : (
                    <Package className="w-10 h-10 text-slate-300" />
                  )}
                </div>
                <Link to={`/portal/catalog/${p.id}`} className="text-base font-bold text-slate-900 hover:text-blue-600">
                  {p.name}
                </Link>
                <div className="text-xs text-slate-500 mt-1">{p.brand} &bull; {p.size_grade || 'Standard'} &bull; SKU: {p.sku}</div>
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
                  <ShoppingCart className="w-3.5 h-3.5" />
                  Add to Cart
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
