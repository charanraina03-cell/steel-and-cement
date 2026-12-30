import { useEffect, useState } from 'react';
import { Truck, CheckCircle2 } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate } from '../../utils/format';
import Badge from '../../components/ui/Badge';
import Spinner from '../../components/ui/Spinner';
import EmptyState from '../../components/ui/EmptyState';
import { useToast } from '../../context/ToastContext';

export default function PortalOrdersPage() {
  const { showToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/portal/orders')
      .then((res) => setOrders(res.data.data))
      .catch((err) => showToast(getErrorMessage(err, 'Failed to load orders'), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  if (loading) return <Spinner />;
  if (orders.length === 0) return <EmptyState title="No orders placed yet" description="Your placed orders and live delivery tracking will appear here." />;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">My Orders &amp; Tracking</h1>
      {orders.map((ord) => (
        <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="text-base font-bold text-slate-900">{ord.order_number}</div>
              <div className="text-xs text-slate-500">Placed on {formatDate(ord.created_at)}</div>
            </div>
            <div className="flex items-center gap-2">
              <Badge status={ord.status} />
              {ord.delivery_status && (
                <span className="inline-flex items-center gap-1 text-xs bg-slate-100 px-2.5 py-1 rounded-full text-slate-700">
                  <Truck className="w-3.5 h-3.5 text-blue-600" />
                  {ord.tracking_number} ({ord.delivery_status.replace('_', ' ')})
                </span>
              )}
            </div>
          </div>

          {['confirmed', 'processing', 'dispatched', 'delivered'].includes(ord.status) && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Order Confirmed — Your order {ord.order_number} is confirmed ({ord.status}).</span>
            </div>
          )}

          <div className="space-y-1.5 text-xs">
            {ord.items?.map((item) => (
              <div key={item.id} className="flex justify-between">
                <span className="text-slate-700">{item.product_name} &times; {item.quantity} {item.unit}</span>
                <span className="font-semibold text-slate-900">{formatCurrency(item.total_amount)}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between pt-3 border-t border-slate-100 text-xs">
            <span className="text-slate-500">Delivery: {ord.delivery_address || 'Registered Address'}</span>
            <span className="text-sm font-bold text-slate-900">Grand Total: {formatCurrency(ord.grand_total)}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
