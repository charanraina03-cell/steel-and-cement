import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Trash2, ShoppingBag, ArrowRight } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency } from '../../utils/format';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import EmptyState from '../../components/ui/EmptyState';

export default function PortalCartPage() {
  const { items, updateQuantity, removeItem, clearCart } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [placing, setPlacing] = useState(false);

  const totals = items.reduce(
    (acc, { product, quantity }) => {
      const sub = Number(product.selling_price) * Number(quantity);
      const gst = (sub * Number(product.gst_percent)) / 100;
      acc.subtotal += sub;
      acc.gst += gst;
      acc.grand += sub + gst;
      return acc;
    },
    { subtotal: 0, gst: 0, grand: 0 }
  );

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'customer') {
      showToast('Please sign in with a Customer account to place portal orders', 'error');
      return;
    }
    setPlacing(true);
    try {
      await api.post('/portal/orders', {
        items: items.map((i) => ({ product_id: i.product.id, quantity: i.quantity })),
        delivery_address: deliveryAddress || undefined,
        notes: notes || undefined,
      });
      clearCart();
      window.dispatchEvent(new Event('dms:notifications-updated'));
      showToast('Order placed! Stock reserved.');
      navigate('/portal/orders');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to place order'), 'error');
    } finally {
      setPlacing(false);
    }
  };

  if (items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Your cart is empty"
        description="Browse our Steel & Cement catalog to add materials for your site."
        action={
          <Link to="/portal/catalog" className="px-4 py-2 bg-navy-900 text-white text-sm font-semibold rounded-xl">
            Browse Catalog
          </Link>
        }
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 space-y-3">
        <h1 className="text-xl font-bold text-slate-900 mb-2">Shopping Cart</h1>
        {items.map(({ product, quantity }) => (
          <div key={product.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4">
            <div>
              <div className="font-bold text-slate-900">{product.name}</div>
              <div className="text-xs text-slate-500">{formatCurrency(product.selling_price)} / {product.unit} (+{product.gst_percent}% GST)</div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min="1"
                max={Number(product.available_stock)}
                value={quantity}
                onChange={(e) => updateQuantity(product.id, Number(e.target.value))}
                className="w-20 px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl"
              />
              <div className="w-28 text-right font-bold text-slate-900">
                {formatCurrency(Number(product.selling_price) * Number(quantity))}
              </div>
              <button onClick={() => removeItem(product.id)} className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={handleCheckout} className="bg-white rounded-2xl border border-slate-200 p-6 h-fit space-y-4">
        <h2 className="text-base font-bold text-slate-900">Order Summary</h2>
        <div className="space-y-2 text-sm border-b border-slate-100 pb-4">
          <div className="flex justify-between"><span className="text-slate-500">Taxable Subtotal</span><span className="font-medium">{formatCurrency(totals.subtotal)}</span></div>
          <div className="flex justify-between"><span className="text-slate-500">Estimated GST</span><span className="font-medium">{formatCurrency(totals.gst)}</span></div>
          <div className="flex justify-between text-base font-bold text-slate-900 pt-2"><span>Grand Total</span><span>{formatCurrency(totals.grand)}</span></div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Site Delivery Address</label>
          <textarea rows={2} value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Leave blank to use registered address" className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Order Notes</label>
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Unloading instructions, timing..." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
        </div>

        <button
          type="submit"
          disabled={placing}
          className="w-full py-2.5 px-4 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
        >
          <span>{placing ? 'Placing Order...' : user ? 'Place Order' : 'Sign In to Checkout'}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}
