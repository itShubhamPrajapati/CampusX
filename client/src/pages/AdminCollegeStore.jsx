import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Plus,
  ShoppingBag,
  Store,
  Upload,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { PurchaseOrderStatusBadge } from '../features/marketplace/components/PurchaseOrderStatusBadge.jsx';
import { marketplaceApi } from '../features/marketplace/marketplaceApi.js';
import {
  LISTING_TYPE_OPTIONS,
  MARKETPLACE_CATEGORY_OPTIONS,
  rupeesToPaise,
} from '../features/marketplace/marketplaceSchemas.js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { formatPaiseToINR } from '../utils/formatters.js';

export function AdminCollegeStore() {
  const qc = useQueryClient();
  const [tab, setTab] = useState('products');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);
  const [pendingActionKey, setPendingActionKey] = useState('');
  const [generatedPickupMap, setGeneratedPickupMap] = useState({});
  const [returnCodesByBooking, setReturnCodesByBooking] = useState({});

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'ACADEMIC',
    brand: 'Official Store',
    listingType: 'SALE',
    condition: 'NEW',
    salePriceRupees: '',
    perDayRupees: '',
    depositRupees: '0',
    stockQuantity: '10',
    lowStockThreshold: '3',
    pickupLocation: 'College Store Counter',
    pickupInstructions: 'Collect during working hours (10 AM - 4 PM).',
  });

  const analyticsQuery = useQuery({
    queryKey: ['admin-college-store', 'analytics'],
    queryFn: () => marketplaceApi.adminGetStoreAnalytics(),
  });
  const productsQuery = useQuery({
    queryKey: ['admin-college-store', 'products'],
    queryFn: () => marketplaceApi.adminListStoreProducts({ limit: 30 }),
  });
  const ordersQuery = useQuery({
    queryKey: ['admin-college-store', 'orders'],
    queryFn: () => marketplaceApi.adminListStoreOrders({ limit: 30 }),
  });
  const bookingsQuery = useQuery({
    queryKey: ['admin-college-store', 'bookings'],
    queryFn: () => marketplaceApi.adminListStoreBookings({ limit: 30 }),
  });

  const analytics = analyticsQuery.data?.data;
  const products = productsQuery.data?.data?.items || [];
  const orders = ordersQuery.data?.data?.orders || [];
  const bookings = bookingsQuery.data?.data?.bookings || [];

  const offersSale = form.listingType === 'SALE' || form.listingType === 'SALE_AND_RENT';
  const offersRent = form.listingType === 'RENT' || form.listingType === 'SALE_AND_RENT';

  function refreshAll() {
    qc.invalidateQueries({ queryKey: ['admin-college-store'] });
    qc.invalidateQueries({ queryKey: ['college-store'] });
    qc.invalidateQueries({ queryKey: ['marketplace'] });
  }

  async function handleCreateProduct(e) {
    e.preventDefault();
    setCreating(true);
    try {
      await marketplaceApi.adminCreateStoreProduct({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        brand: form.brand.trim(),
        listingType: form.listingType,
        condition: form.condition,
        salePricePaise: offersSale ? rupeesToPaise(form.salePriceRupees) : null,
        pricing: {
          perDayPaise: offersRent ? rupeesToPaise(form.perDayRupees) : null,
          perWeekPaise: null,
        },
        depositPaise: offersRent ? rupeesToPaise(form.depositRupees || '0') : 0,
        stockQuantity: Number(form.stockQuantity || 10),
        lowStockThreshold: Number(form.lowStockThreshold || 3),
        pickupLocation: form.pickupLocation.trim(),
        pickupInstructions: form.pickupInstructions.trim(),
      });
      toast.success('Store product draft created. Upload at least 1 photo to publish.');
      setShowCreate(false);
      setForm({
        ...form,
        title: '',
        description: '',
        salePriceRupees: '',
        perDayRupees: '',
      });
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Unable to create College Store product.');
    } finally {
      setCreating(false);
    }
  }

  async function handleUploadImage(productId, files) {
    if (!files?.length) return;
    setUploadingId(productId);
    try {
      await marketplaceApi.adminUploadStoreImages(productId, Array.from(files));
      toast.success('Product image uploaded.');
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Image upload failed.');
    } finally {
      setUploadingId(null);
    }
  }

  async function handlePublishProduct(productId) {
    const key = `publish:${productId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      await marketplaceApi.adminPublishStoreProduct(productId);
      toast.success('Official College Store product published!');
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Upload at least 1 photo before publishing.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleToggleProductStatus(productId, nextStatus) {
    const key = `status:${productId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      await marketplaceApi.adminUpdateStoreProductStatus(productId, nextStatus);
      toast.success(`Store product marked ${nextStatus}.`);
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Unable to update store product status.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleOrderStatus(orderId, status) {
    const key = `order:${orderId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      await marketplaceApi.adminUpdateStoreOrderStatus(orderId, { status });
      toast.success(`Store order moved to ${status}.`);
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Unable to update store order.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleCancelOrder(orderId) {
    const key = `cancel:${orderId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      await marketplaceApi.adminCancelStoreOrder(orderId, {
        reason: 'Cancelled by College Store Administrator',
      });
      toast.success('Store order cancelled & inventory released.');
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Unable to cancel store order.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleBookingDecision(bookingId, decision) {
    const key = `booking:${bookingId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      if (decision === 'ACCEPT') {
        await marketplaceApi.adminAcceptStoreBooking(bookingId);
        toast.success('College rental booking accepted.');
      } else {
        await marketplaceApi.adminRejectStoreBooking(bookingId, 'Unavailable at store counter');
        toast.success('College rental booking declined.');
      }
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Booking action failed.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleGeneratePickupQR(bookingId) {
    const key = `pickup:${bookingId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      const res = await marketplaceApi.adminGenerateStorePickupToken(bookingId);
      const code = res?.data?.manualCode || '';
      if (code) {
        setGeneratedPickupMap((prev) => ({
          ...prev,
          [bookingId]: { manualCode: code, expiresAt: res?.data?.expiresAt || null },
        }));
      }
      toast.success(`Pickup code ready: ${code || 'QR generated'}`);
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Could not generate store pickup QR.');
    } finally {
      setPendingActionKey('');
    }
  }

  async function handleConsumeReturnCode(bookingId) {
    const code = String(returnCodesByBooking[bookingId] || '').trim();
    if (!code) {
      toast.error('Enter the student return verification code first.');
      return;
    }
    const key = `return:${bookingId}`;
    if (pendingActionKey === key) return;
    setPendingActionKey(key);
    try {
      await marketplaceApi.adminConsumeStoreReturnToken(bookingId, { code });
      toast.success('Store rental return verified and booking completed.');
      setReturnCodesByBooking((prev) => ({ ...prev, [bookingId]: '' }));
      refreshAll();
    } catch (err) {
      toast.error(err?.message || 'Invalid or expired return verification code.');
    } finally {
      setPendingActionKey('');
    }
  }

  if (analyticsQuery.isLoading) {
    return <Spinner fullHeight label="Loading Official College Store console..." />;
  }

  if (analyticsQuery.isError) {
    return (
      <ErrorState
        title="Could Not Load College Store Console"
        message={analyticsQuery.error?.message}
        onRetry={() => analyticsQuery.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="cx-surface flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-secondary-text">
            Admin Storefront Management
          </p>
          <h1 className="font-display text-2xl font-extrabold text-on-surface">
            Official College Store Console
          </h1>
          <p className="mt-1 text-xs text-secondary-text">
            Manage brand-new official products, college-owned rental gear, inventory alerts, and
            counter fulfillment.
          </p>
        </div>

        <Button type="button" variant="primary" size="sm" onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {showCreate ? 'Close Form' : 'Add Store Product'}
        </Button>
      </div>

      {/* Test Mode Disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-outline bg-surface p-4 text-xs text-secondary-text">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-on-surface" aria-hidden="true" />
        <span>
          <strong className="text-on-surface">Test Mode / Simulated Reporting:</strong>{' '}
          {analytics?.reportingDisclaimer ||
            'Gross sales and rental revenues reflect Test Mode / Mock simulated orders only, not live bank settlements.'}
        </span>
      </div>

      {/* KPI Strip */}
      {analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Active Products
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
                {analytics.inventory?.totalActiveProducts ?? 0}
              </p>
            </div>
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Available Units
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
                {analytics.inventory?.availableUnits ?? 0}
              </p>
            </div>
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Low Stock Alerts
              </p>
              <p className="mt-1 text-2xl font-extrabold tabular-nums text-on-surface">
                {analytics.inventory?.lowStockCount ?? 0}
              </p>
            </div>
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Store Gross Sales (Test)
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-on-surface">
                {formatPaiseToINR(analytics.grossReporting?.collegeStoreGrossSalesPaise || 0, {
                  compactWholeRupees: true,
                })}
              </p>
            </div>
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Store Rentals (Test)
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-on-surface">
                {formatPaiseToINR(analytics.grossReporting?.collegeRentalGrossRevenuePaise || 0, {
                  compactWholeRupees: true,
                })}
              </p>
            </div>
            <div className="cx-surface p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-secondary-text">
                Student Gross Sales (Test)
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-on-surface">
                {formatPaiseToINR(analytics.grossReporting?.studentMarketplaceGrossSalesPaise || 0, {
                  compactWholeRupees: true,
                })}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 rounded-xl border border-outline bg-surface px-4 py-3 text-xs tabular-nums text-secondary-text">
            <span>
              Pending Payment: <strong className="text-on-surface">{analytics.orders?.pendingPayment ?? 0}</strong>
            </span>
            <span>•</span>
            <span>
              Confirmed: <strong className="text-on-surface">{analytics.orders?.confirmed ?? 0}</strong>
            </span>
            <span>•</span>
            <span>
              Preparing/Pickup:{' '}
              <strong className="text-on-surface">
                {(analytics.orders?.preparing ?? 0) + (analytics.orders?.readyForPickup ?? 0)}
              </strong>
            </span>
            <span>•</span>
            <span>
              Completed: <strong className="text-on-surface">{analytics.orders?.completed ?? 0}</strong>
            </span>
            <span>•</span>
            <span>
              Cancelled: <strong className="text-on-surface">{analytics.orders?.cancelled ?? 0}</strong>
            </span>
            <span>•</span>
            <span>
              Refund Requests: <strong className="text-on-surface">{analytics.orders?.refundRequests ?? 0}</strong>
            </span>
          </div>

          {analytics.inventory?.lowStockProducts?.length > 0 && (
            <div className="cx-surface p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-on-surface">
                Low-Stock Official Store Inventory
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {analytics.inventory.lowStockProducts.map((lowItem) => (
                  <span
                    key={lowItem.id}
                    className="rounded-lg border border-outline bg-background px-3 py-1.5 text-xs font-medium text-on-surface"
                  >
                    {lowItem.title} — <strong>{lowItem.availableQuantity}</strong> left
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create Form */}
      {showCreate && (
        <form onSubmit={handleCreateProduct} className="cx-surface space-y-4 p-6">
          <h2 className="font-display text-lg font-bold text-on-surface">
            Add Official College Store Product
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <input
              required
              placeholder="Product title (min 5 chars)"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
            />
            <select
              value={form.listingType}
              onChange={(e) => setForm({ ...form, listingType: e.target.value })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
            >
              {LISTING_TYPE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
            >
              {MARKETPLACE_CATEGORY_OPTIONS.filter((c) => c.value !== 'ALL').map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              required
              type="number"
              min="1"
              placeholder="Stock Quantity"
              value={form.stockQuantity}
              onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm tabular-nums text-on-surface"
            />
            {offersSale && (
              <input
                required
                type="number"
                min="1"
                placeholder="Sale Price (₹)"
                value={form.salePriceRupees}
                onChange={(e) => setForm({ ...form, salePriceRupees: e.target.value })}
                className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm tabular-nums text-on-surface"
              />
            )}
            {offersRent && (
              <input
                required
                type="number"
                min="1"
                placeholder="Daily Rental Rate (₹)"
                value={form.perDayRupees}
                onChange={(e) => setForm({ ...form, perDayRupees: e.target.value })}
                className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm tabular-nums text-on-surface"
              />
            )}
            <input
              required
              placeholder="Counter / Pickup Location"
              value={form.pickupLocation}
              onChange={(e) => setForm({ ...form, pickupLocation: e.target.value })}
              className="min-h-[40px] rounded-xl border border-outline bg-background px-3 text-sm text-on-surface"
            />
          </div>
          <textarea
            required
            rows={3}
            placeholder="Official store product description (min 20 chars)..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-xl border border-outline bg-background p-3 text-sm text-on-surface"
          />
          <Button type="submit" variant="primary" isLoading={creating}>
            Create Draft Store Product
          </Button>
        </form>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-outline pb-3">
        {[
          { key: 'products', label: `Store Inventory (${products.length})` },
          { key: 'orders', label: `Purchase Orders (${orders.length})` },
          { key: 'bookings', label: `College Rentals (${bookings.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={[
              'min-h-[38px] rounded-xl px-4 text-xs font-bold transition-colors',
              tab === t.key
                ? 'bg-primary text-on-primary'
                : 'border border-outline bg-surface text-on-surface',
            ].join(' ')}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'products' && (
        <div className="space-y-3">
          {productsQuery.isLoading ? (
            <Spinner label="Loading Official College Store inventory..." />
          ) : productsQuery.isError ? (
            <ErrorState
              title="Could Not Load Store Products"
              message={productsQuery.error?.message}
              onRetry={() => productsQuery.refetch()}
            />
          ) : products.length === 0 ? (
            <EmptyState
              icon={Store}
              title="No Official College Store products yet"
              description="Add a new store product to start selling or renting from campus inventory."
            />
          ) : (
            products.map((item) => (
              <div
                key={item.id}
                className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="dark">{item.listingType}</Badge>
                    <Badge variant="neutral">{item.status}</Badge>
                    <span className="text-xs font-semibold tabular-nums text-secondary-text">
                      Avail: {item.availableQuantity} • Reserved: {item.reservedQuantity} • Sold:{' '}
                      {item.soldQuantity}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-bold text-on-surface">{item.title}</h3>
                  <p className="text-xs tabular-nums text-secondary-text">
                    {item.salePricePaise
                      ? `Sale: ${formatPaiseToINR(item.salePricePaise, { compactWholeRupees: true })}`
                      : ''}
                    {item.pricing?.perDayPaise
                      ? ` • Rent: ${formatPaiseToINR(item.pricing.perDayPaise, { compactWholeRupees: true })}/day`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline bg-background px-3 py-2 text-xs font-semibold text-on-surface">
                    <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                    {uploadingId === item.id ? 'Uploading...' : `Photo (${item.images?.length || 0})`}
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={(e) => handleUploadImage(item.id, e.target.files)}
                    />
                  </label>
                  {item.status === 'DRAFT' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={pendingActionKey === `publish:${item.id}`}
                      onClick={() => handlePublishProduct(item.id)}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Publish
                    </Button>
                  )}
                  {item.status === 'ACTIVE' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={pendingActionKey === `status:${item.id}`}
                      onClick={() => handleToggleProductStatus(item.id, 'PAUSED')}
                    >
                      Pause
                    </Button>
                  )}
                  {item.status === 'PAUSED' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={pendingActionKey === `status:${item.id}`}
                      onClick={() => handleToggleProductStatus(item.id, 'ACTIVE')}
                    >
                      Activate
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-3">
          {ordersQuery.isLoading ? (
            <Spinner label="Loading store purchase orders..." />
          ) : ordersQuery.isError ? (
            <ErrorState
              title="Could Not Load Store Orders"
              message={ordersQuery.error?.message}
              onRetry={() => ordersQuery.refetch()}
            />
          ) : orders.length === 0 ? (
            <EmptyState
              icon={ShoppingBag}
              title="No store purchase orders yet"
              description="Student purchases from the Official College Store will appear here."
            />
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {order.orderNumber}
                    </span>
                    <PurchaseOrderStatusBadge status={order.orderStatus} />
                  </div>
                  <p className="font-display text-sm font-bold text-on-surface">
                    {order.items?.[0]?.title} × {order.items?.[0]?.quantity || 1} —{' '}
                    {formatPaiseToINR(order.totalPaise, { compactWholeRupees: true })}
                  </p>
                  <p className="text-xs text-secondary-text">
                    Buyer: {order.buyer?.fullName || 'Student'} • Payment: {order.paymentStatus}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {order.orderStatus === 'CONFIRMED' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      isLoading={pendingActionKey === `order:${order.id}`}
                      onClick={() => handleOrderStatus(order.id, 'PREPARING')}
                    >
                      Preparing
                    </Button>
                  )}
                  {(order.orderStatus === 'CONFIRMED' || order.orderStatus === 'PREPARING') && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={pendingActionKey === `order:${order.id}`}
                      onClick={() => handleOrderStatus(order.id, 'READY_FOR_PICKUP')}
                    >
                      Ready for Pickup
                    </Button>
                  )}
                  {order.orderStatus === 'READY_FOR_PICKUP' && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      isLoading={pendingActionKey === `order:${order.id}`}
                      onClick={() => handleOrderStatus(order.id, 'COMPLETED')}
                    >
                      Complete Pickup
                    </Button>
                  )}
                  {!['CANCELLED', 'REFUNDED', 'COMPLETED'].includes(order.orderStatus) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      isLoading={pendingActionKey === `cancel:${order.id}`}
                      onClick={() => handleCancelOrder(order.id)}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookingsQuery.isLoading ? (
            <Spinner label="Loading college rental bookings..." />
          ) : bookingsQuery.isError ? (
            <ErrorState
              title="Could Not Load College Rentals"
              message={bookingsQuery.error?.message}
              onRetry={() => bookingsQuery.refetch()}
            />
          ) : bookings.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No college rental bookings yet"
              description="Student rental requests for Official College Store items appear here."
            />
          ) : (
            bookings.map((bk) => (
              <div
                key={bk.id}
                className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {bk.bookingNumber}
                    </span>
                    <Badge variant="dark">{bk.status}</Badge>
                  </div>
                  <p className="font-display text-sm font-bold text-on-surface">
                    {bk.item?.title || 'Store Rental'} ({bk.startDate} → {bk.endDate})
                  </p>
                  <p className="text-xs text-secondary-text">
                    Renter: {bk.renter?.fullName || 'Verified Student'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {bk.status === 'REQUESTED' && (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={pendingActionKey === `booking:${bk.id}`}
                        onClick={() => handleBookingDecision(bk.id, 'ACCEPT')}
                      >
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        isLoading={pendingActionKey === `booking:${bk.id}`}
                        onClick={() => handleBookingDecision(bk.id, 'REJECT')}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {bk.status === 'CONFIRMED' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={pendingActionKey === `pickup:${bk.id}`}
                        onClick={() => handleGeneratePickupQR(bk.id)}
                      >
                        Generate Pickup Code
                      </Button>
                      {generatedPickupMap[bk.id]?.manualCode && (
                        <span className="rounded-lg border border-outline bg-background px-2.5 py-1 font-mono text-xs font-bold text-on-surface">
                          Code: {generatedPickupMap[bk.id].manualCode}
                        </span>
                      )}
                    </div>
                  )}
                  {['ACTIVE', 'RETURN_REQUESTED'].includes(bk.status) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        value={returnCodesByBooking[bk.id] || ''}
                        onChange={(e) =>
                          setReturnCodesByBooking((prev) => ({
                            ...prev,
                            [bk.id]: e.target.value,
                          }))
                        }
                        placeholder="Return code (e.g. ABCD-1234)"
                        aria-label={`Return verification code for ${bk.bookingNumber}`}
                        className="min-h-[34px] w-44 rounded-lg border border-outline bg-background px-2.5 font-mono text-xs text-on-surface"
                      />
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={pendingActionKey === `return:${bk.id}`}
                        onClick={() => handleConsumeReturnCode(bk.id)}
                      >
                        Verify Return
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
