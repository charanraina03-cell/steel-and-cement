import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, ShoppingCart, Package } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatNumber } from '../../utils/format';
import { useCart } from '../../context/CartContext';
import { useToast } from '../../context/ToastContext';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';

export default function PortalProductDetailPage() {
  const { id } = useParams();
  const { addItem } = useCart();
  const { showToast } = useToast();
  const [product, setProduct] = useState(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get(`/portal/catalog/${id}`)
      .then((res) => setProduct(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Product not found'), 'error'))
      .finally(() => setLoading(false));
  }, [id, showToast]);

  if (loading) return <Spinner />;
  if (!product) return null;

  return (
    <div className="space-y-6">
      <Link to="/portal/catalog" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900">
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </Link>

      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div className="bg-slate-50 rounded-2xl border border-slate-100 h-72 flex items-center justify-center overflow-hidden">
          {product.image_url ? (
            <img src={product.image_url} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <Package className="w-16 h-16 text-slate-300" />
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Badge color={product.material_type === 'steel' ? 'blue' : 'teal'}>{product.category_name}</Badge>
            <Badge color={Number(product.available_stock) > 0 ? 'green' : 'red'}>
              {formatNumber(product.available_stock)} {product.unit} available
            </Badge>
          </div>

          <h1 className="text-2xl font-bold text-slate-900">{product.name}</h1>
          <div className="text-sm text-slate-500">Brand: <span className="font-semibold text-slate-800">{product.brand}</span> &bull; Grade/Size: <span className="font-semibold text-slate-800">{product.size_grade || 'Standard'}</span></div>
          <div className="text-xs font-mono text-slate-500">SKU: {product.sku}</div>

          <div className="pt-2">
            <div className="text-3xl font-extrabold text-slate-900">{formatCurrency(product.selling_price)}</div>
            <div className="text-xs text-slate-500">per {product.unit} &bull; +{product.gst_percent}% GST applicable</div>
          </div>

          {product.description && <p className="text-sm text-slate-600">{product.description}</p>}

          <div className="flex items-center gap-3 pt-4">
            <input
              type="number"
              min="1"
              max={Number(product.available_stock) || 1}
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-24 px-3 py-2.5 text-sm border border-slate-200 rounded-xl"
            />
            <button
              disabled={Number(product.available_stock) <= 0}
              onClick={() => { addItem(product, qty); showToast('Added to cart'); }}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-xl disabled:opacity-40"
            >
              <ShoppingCart className="w-4 h-4" />
              Add to Cart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
