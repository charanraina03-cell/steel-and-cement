import { useCallback, useEffect, useState } from 'react';
import { ArrowDownCircle, ArrowUpCircle, Sliders, AlertTriangle, Search, Warehouse, ArrowLeftRight } from 'lucide-react';
import api, { getErrorMessage } from '../../api/client';
import { formatCurrency, formatDate, formatNumber } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Badge from '../../components/ui/Badge';
import Modal from '../../components/ui/Modal';
import Spinner from '../../components/ui/Spinner';
import { useToast } from '../../context/ToastContext';

export default function InventoryPage() {
  const { showToast } = useToast();
  const [tab, setTab] = useState('stock');
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState(null);
  const [movements, setMovements] = useState([]);
  const [warehouses, setWarehouses] = useState([]);
  const [warehouseStock, setWarehouseStock] = useState([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferForm, setTransferForm] = useState({ from_warehouse_id: '', to_warehouse_id: '', product_id: '', quantity: '', notes: '' });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [lowOnly, setLowOnly] = useState(false);

  const [moveOpen, setMoveOpen] = useState(false);
  const [moveForm, setMoveForm] = useState({
    product_id: '',
    movement_type: 'stock_in',
    quantity: '',
    new_stock: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [invRes, movRes, whRes] = await Promise.all([
        api.get('/inventory', { params: { search: search || undefined, low_stock: lowOnly ? 'true' : undefined } }),
        api.get('/inventory/movements'),
        api.get('/warehouses').catch(() => ({ data: { data: { warehouses: [], stock: [] } } })),
      ]);
      setItems(invRes.data.data.items);
      setSummary(invRes.data.data.summary);
      setMovements(movRes.data.data);
      setWarehouses(whRes.data.data?.warehouses || []);
      setWarehouseStock(whRes.data.data?.stock || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load inventory'), 'error');
    } finally {
      setLoading(false);
    }
  }, [search, lowOnly, showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const openMove = (product, type = 'stock_in') => {
    setMoveForm({
      product_id: product?.id || items[0]?.id || '',
      movement_type: type,
      quantity: '',
      new_stock: product ? String(product.current_stock) : '',
      notes: '',
    });
    setMoveOpen(true);
  };

  const handleMove = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/inventory/move', moveForm);
      showToast('Inventory updated');
      setMoveOpen(false);
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Inventory update failed'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory Management"
        subtitle="Real-time transactional stock control, valuation, damaged stock, and movement ledger"
        actions={
          <button onClick={() => openMove(null, 'stock_in')} className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 text-white text-sm font-semibold rounded-xl">
            <Sliders className="w-4 h-4" />
            Stock Movement
          </button>
        }
      />

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Available Stock</div>
            <div className="text-lg font-bold text-slate-900 mt-1">{formatNumber(summary.totalAvailable)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Reserved (Orders)</div>
            <div className="text-lg font-bold text-blue-600 mt-1">{formatNumber(summary.totalReserved)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Damaged Stock</div>
            <div className="text-lg font-bold text-red-600 mt-1">{formatNumber(summary.totalDamaged)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Cost Valuation</div>
            <div className="text-lg font-bold text-slate-900 mt-1">{formatCurrency(summary.totalCostValuation)}</div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Low-Stock SKUs</div>
            <div className="text-lg font-bold text-amber-600 mt-1">{summary.lowStockCount}</div>
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1">
          <button
            onClick={() => setTab('stock')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg ${tab === 'stock' ? 'bg-navy-900 text-white' : 'text-slate-600'}`}
          >
            Product Stock
          </button>
          <button
            onClick={() => setTab('movements')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg ${tab === 'movements' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
          >
            Movement History
          </button>
          <button
            onClick={() => setTab('warehouses')}
            className={`px-4 py-1.5 text-sm font-medium rounded-lg ${tab === 'warehouses' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
          >
            Warehouses &amp; Transfers
          </button>
        </div>

        {tab === 'stock' && (
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU or product..."
                className="pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
              />
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-xl cursor-pointer">
              <input type="checkbox" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} />
              Low-stock only
            </label>
          </div>
        )}
      </div>

      {loading ? (
        <Spinner />
      ) : tab === 'stock' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Product</th>
                  <th className="text-right px-4 py-3 font-semibold">On Hand</th>
                  <th className="text-right px-4 py-3 font-semibold">Reserved</th>
                  <th className="text-right px-4 py-3 font-semibold">Available</th>
                  <th className="text-right px-4 py-3 font-semibold">Damaged</th>
                  <th className="text-right px-4 py-3 font-semibold">Cost Value</th>
                  <th className="text-right px-4 py-3 font-semibold">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item) => {
                  const isLow = Number(item.available_stock) <= Number(item.min_stock_level);
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{item.name}</div>
                        <div className="text-xs text-slate-500">{item.sku} &bull; {item.category_name}</div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{formatNumber(item.current_stock)} {item.unit}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-blue-600">{formatNumber(item.reserved_stock)}</td>
                      <td className="px-4 py-3 text-right">
                        <Badge color={isLow ? 'red' : 'green'}>
                          {formatNumber(item.available_stock)} {item.unit}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-slate-500">{formatNumber(item.damaged_stock)}</td>
                      <td className="px-4 py-3 text-right tabular-nums font-medium">{formatCurrency(item.stock_cost_value)}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button onClick={() => openMove(item, 'stock_in')} className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg" title="Stock In">
                            <ArrowDownCircle className="w-4 h-4" />
                          </button>
                          <button onClick={() => openMove(item, 'stock_out')} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg" title="Stock Out">
                            <ArrowUpCircle className="w-4 h-4" />
                          </button>
                          <button onClick={() => openMove(item, 'adjustment')} className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg" title="Adjust">
                            <Sliders className="w-4 h-4" />
                          </button>
                          <button onClick={() => openMove(item, 'damaged')} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg" title="Mark Damaged">
                            <AlertTriangle className="w-4 h-4" />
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
      ) : tab === 'warehouses' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setTransferForm({
                  from_warehouse_id: warehouses[0]?.id ? String(warehouses[0].id) : '',
                  to_warehouse_id: warehouses[1]?.id ? String(warehouses[1].id) : '',
                  product_id: items[0]?.id ? String(items[0].id) : '',
                  quantity: '',
                  notes: '',
                });
                setTransferOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl"
            >
              <ArrowLeftRight className="w-4 h-4" />
              Transfer Stock Between Warehouses
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {warehouses.map((w) => {
              const wItems = warehouseStock.filter((s) => s.warehouse_id === w.id);
              return (
                <div key={w.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Warehouse className="w-4 h-4 text-blue-600" />
                      <span className="font-bold text-slate-900">{w.name}</span>
                      <span className="text-xs font-mono text-slate-400">({w.code})</span>
                    </div>
                    {w.is_default ? <span className="text-[11px] px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 font-semibold">Default</span> : null}
                  </div>
                  <div className="text-xs text-slate-500">{w.address}, {w.city} · Manager: {w.manager_name || '—'}</div>
                  <div className="border-t border-slate-100 pt-2 max-h-48 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {wItems.length === 0 ? (
                      <div className="py-3 text-slate-400 text-center">No stock recorded in this warehouse</div>
                    ) : (
                      wItems.map((wi) => (
                        <div key={wi.product_id} className="py-1.5 flex justify-between">
                          <span className="text-slate-700">{wi.product_name}</span>
                          <span className="font-bold text-slate-900">{formatNumber(wi.quantity)} {wi.unit}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="text-left px-4 py-3 font-semibold">Date</th>
                  <th className="text-left px-4 py-3 font-semibold">Product</th>
                  <th className="text-left px-4 py-3 font-semibold">Type</th>
                  <th className="text-right px-4 py-3 font-semibold">Qty</th>
                  <th className="text-right px-4 py-3 font-semibold">Before &rarr; After</th>
                  <th className="text-left px-4 py-3 font-semibold">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-3 text-xs text-slate-500">{formatDate(m.created_at)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.product_name}</td>
                    <td className="px-4 py-3"><Badge status={m.movement_type} /></td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">{formatNumber(m.quantity)} {m.unit}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-xs text-slate-600">{formatNumber(m.stock_before)} &rarr; {formatNumber(m.stock_after)}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{m.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={moveOpen} onClose={() => setMoveOpen(false)} title="Record Stock Movement" maxWidth="max-w-md">
        <form onSubmit={handleMove} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product *</label>
            <select required value={moveForm.product_id} onChange={(e) => setMoveForm({ ...moveForm, product_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              {items.map((i) => (
                <option key={i.id} value={i.id}>{i.name} (Avail: {i.available_stock} {i.unit})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Movement Type *</label>
            <select value={moveForm.movement_type} onChange={(e) => setMoveForm({ ...moveForm, movement_type: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
              <option value="stock_in">Stock In</option>
              <option value="stock_out">Stock Out</option>
              <option value="adjustment">Stock Adjustment (Set Exact Level)</option>
              <option value="damaged">Mark Damaged Stock</option>
            </select>
          </div>
          {moveForm.movement_type === 'adjustment' ? (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Physical Stock Level *</label>
              <input type="number" step="0.01" required value={moveForm.new_stock} onChange={(e) => setMoveForm({ ...moveForm, new_stock: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity *</label>
              <input type="number" step="0.01" min="0.01" required value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} placeholder="Reason or reference..." className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMoveOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-navy-900 text-white rounded-xl">
              {saving ? 'Updating...' : 'Apply Stock Update'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={transferOpen} onClose={() => setTransferOpen(false)} title="Inter-Warehouse Stock Transfer" maxWidth="max-w-md">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setSaving(true);
            try {
              await api.post('/warehouses/transfer', transferForm);
              showToast('Stock transferred successfully');
              setTransferOpen(false);
              load();
            } catch (err) {
              showToast(getErrorMessage(err, 'Transfer failed'), 'error');
            } finally {
              setSaving(false);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">From Warehouse</label>
            <select required value={transferForm.from_warehouse_id} onChange={(e) => setTransferForm({ ...transferForm, from_warehouse_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">To Warehouse</label>
            <select required value={transferForm.to_warehouse_id} onChange={(e) => setTransferForm({ ...transferForm, to_warehouse_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Product</label>
            <select required value={transferForm.product_id} onChange={(e) => setTransferForm({ ...transferForm, product_id: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl">
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity</label>
            <input required type="number" step="0.01" min="0.01" value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Notes</label>
            <input value={transferForm.notes} onChange={(e) => setTransferForm({ ...transferForm, notes: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTransferOpen(false)} className="px-4 py-2 text-sm border border-slate-200 rounded-xl">Cancel</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700">
              {saving ? 'Transferring...' : 'Transfer Stock'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
