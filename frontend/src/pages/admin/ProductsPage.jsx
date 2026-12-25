import { useCallback, useEffect, useState } from 'react';
import { Plus, Search, Eye, Pencil, Trash2, Package } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatNumber } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

const initialForm = {
  sku: '',
  name: '',
  category_id: '',
  brand: '',
  size_grade: '',
  unit: 'MT',
  purchase_price: '',
  selling_price: '',
  gst_percent: '18',
  min_stock_level: '10',
  current_stock: '0',
  description: '',
};

export default function ProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [materialFilter, setMaterialFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sort, setSort] = useState('name_asc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [imageFile, setImageFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const [viewProduct, setViewProduct] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, catRes] = await Promise.all([
        api.get('/products', {
          params: {
            search: search || undefined,
            material_type: materialFilter || undefined,
            category_id: categoryFilter || undefined,
            sort,
          },
        }),
        api.get('/categories'),
      ]);
      setProducts(prodRes.data.data);
      setCategories(catRes.data.data);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load products'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, materialFilter, categoryFilter, sort, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({ ...initialForm, category_id: categories[0]?.id || '' });
    setImageFile(null);
    setFormOpen(true);
  };

  const openEdit = (p) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category_id: p.category_id,
      brand: p.brand,
      size_grade: p.size_grade || '',
      unit: p.unit,
      purchase_price: p.purchase_price,
      selling_price: p.selling_price,
      gst_percent: p.gst_percent,
      min_stock_level: p.min_stock_level,
      current_stock: p.current_stock,
      description: p.description || '',
    });
    setImageFile(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      if (imageFile) fd.append('image', imageFile);

      if (editing) {
        await api.put(`/products/${editing.id}`, fd);
        showToast('Product updated');
      } else {
        await api.post('/products', fd);
        showToast('Product added');
      }
      setFormOpen(false);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save product'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/products/${deleteTarget.id}`);
      showToast('Product removed');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product Catalog"
        subtitle="Manage Steel & Cement SKUs, grades, GST rates, pricing, and reorder thresholds"
        actions={
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        }
      />

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by SKU, name, brand, or grade..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
        </div>
        <select
          value={materialFilter}
          onChange={(e) => setMaterialFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">All Materials</option>
          <option value="steel">Steel</option>
          <option value="cement">Cement</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="name_asc">Name (A-Z)</option>
          <option value="price_asc">Price (Low-High)</option>
          <option value="price_desc">Price (High-Low)</option>
          <option value="stock_asc">Stock (Low-High)</option>
          <option value="newest">Newest First</option>
        </select>
      </div>

      {loading ? (
        <Spinner />
      ) : products.length === 0 ? (
        <EmptyState icon={Package} title="No products found" description="Try adjusting your search or add a new Steel or Cement product." />
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Product</th>
                  <th className="text-left px-4 py-3 font-semibold">Category</th>
                  <th className="text-left px-4 py-3 font-semibold">Brand / Grade</th>
                  <th className="text-right px-4 py-3 font-semibold">Purchase</th>
                  <th className="text-right px-4 py-3 font-semibold">Selling</th>
                  <th className="text-right px-4 py-3 font-semibold">GST</th>
                  <th className="text-right px-4 py-3 font-semibold">Available</th>
                  <th className="text-right px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const isLow = Number(p.available_stock) <= Number(p.min_stock_level);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.image_url ? (
                            <img src={p.image_url} alt={p.name} className="w-10 h-10 rounded-lg object-cover border border-slate-200" />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                              <Package className="w-5 h-5" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{p.name}</div>
                            <div className="text-xs text-slate-500">{p.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge color={p.material_type === 'steel' ? 'blue' : 'teal'}>{p.category_name}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-900 font-medium">{p.brand}</div>
                        <div className="text-xs text-slate-500">{p.size_grade || 'Standard'}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{formatCurrency(p.purchase_price)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">{formatCurrency(p.selling_price)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-600">{p.gst_percent}%</td>
                      <td className="px-4 py-3 text-right">
                        <Badge color={isLow ? 'red' : 'green'}>
                          {formatNumber(p.available_stock)} {p.unit}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => setViewProduct(p)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" title="View">
                            <Eye className="w-4 h-4" />
                          </button>
                          <button onClick={() => openEdit(p)} className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50" title="Edit">
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button onClick={() => setDeleteTarget(p)} className="p-1.5 rounded-lg text-red-600 hover:bg-red-50" title="Delete">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? 'Edit Product' : 'Add New Product'}>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">SKU *</label>
            <input required value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl uppercase" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Name *</label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Category *</label>
            <select required value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="">Select Category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name} ({c.material_type})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Brand *</label>
            <input required value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Size / Grade</label>
            <input value={form.size_grade} onChange={(e) => setForm({ ...form, size_grade: e.target.value })} placeholder="e.g. 12mm / Fe 550D" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Unit *</label>
            <select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="MT">MT (Metric Ton)</option>
              <option value="Kg">Kg</option>
              <option value="Bag">Bag (50kg / 25kg)</option>
              <option value="Piece">Piece</option>
              <option value="Coil">Coil</option>
              <option value="Bundle">Bundle</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Purchase Price (₹) *</label>
            <input type="number" step="0.01" required value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Selling Price (₹) *</label>
            <input type="number" step="0.01" required value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">GST % *</label>
            <select value={form.gst_percent} onChange={(e) => setForm({ ...form, gst_percent: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="5">5%</option>
              <option value="12">12%</option>
              <option value="18">18% (Steel)</option>
              <option value="28">28% (Cement)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Min Stock Alert Level *</label>
            <input type="number" step="0.01" required value={form.min_stock_level} onChange={(e) => setForm({ ...form, min_stock_level: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          {!editing && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Opening Stock</label>
              <input type="number" step="0.01" value={form.current_stock} onChange={(e) => setForm({ ...form, current_stock: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product Image</label>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setImageFile(e.target.files?.[0] || null)} className="w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:font-medium" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl disabled:opacity-50">
              {saving ? 'Saving...' : editing ? 'Update Product' : 'Create Product'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      <Modal open={Boolean(viewProduct)} onClose={() => setViewProduct(null)} title={viewProduct?.name || 'Product Details'}>
        {viewProduct && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl">
              <div><span className="text-slate-500 text-xs">SKU</span><div className="font-semibold">{viewProduct.sku}</div></div>
              <div><span className="text-slate-500 text-xs">Category</span><div className="font-semibold">{viewProduct.category_name}</div></div>
              <div><span className="text-slate-500 text-xs">Brand</span><div className="font-semibold">{viewProduct.brand}</div></div>
              <div><span className="text-slate-500 text-xs">Size / Grade</span><div className="font-semibold">{viewProduct.size_grade || '—'}</div></div>
              <div><span className="text-slate-500 text-xs">Purchase Price</span><div className="font-semibold">{formatCurrency(viewProduct.purchase_price)}</div></div>
              <div><span className="text-slate-500 text-xs">Selling Price</span><div className="font-semibold">{formatCurrency(viewProduct.selling_price)}</div></div>
              <div><span className="text-slate-500 text-xs">Available Stock</span><div className="font-semibold">{formatNumber(viewProduct.available_stock)} {viewProduct.unit}</div></div>
              <div><span className="text-slate-500 text-xs">Reserved / Damaged</span><div className="font-semibold">{formatNumber(viewProduct.reserved_stock)} / {formatNumber(viewProduct.damaged_stock)}</div></div>
            </div>
            {viewProduct.description && <p className="text-slate-600">{viewProduct.description}</p>}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Product"
        message={`Are you sure you want to remove "${deleteTarget?.name}" from active catalog?`}
        confirmText="Delete Product"
      />
    </div>
  );
}
