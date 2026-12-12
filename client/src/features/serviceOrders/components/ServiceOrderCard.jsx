import { ArrowRight, Briefcase, Calendar, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatISTTimestamp, formatPaiseToINR } from '../../../utils/formatters.js';
import { ServiceOrderStatusBadge } from './ServiceOrderStatusBadge.jsx';

export function ServiceOrderCard({ order, viewAs = 'buyer', actions = null }) {
  const counterparty = viewAs === 'provider' ? order.buyer : order.provider;
  const counterpartyLabel = viewAs === 'provider' ? 'Buyer' : 'Provider';

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs font-semibold text-brand-700">
              {order.orderNumber}
            </span>
            <ServiceOrderStatusBadge status={order.status} />
          </div>

          <h3 className="font-display text-base font-bold text-neutral-900">
            <Link to={`/dashboard/service-orders/${order.id}`} className="hover:text-brand-700">
              {order.serviceTitleSnapshot}
            </Link>
          </h3>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
            <span className="inline-flex items-center gap-1">
              <User className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
              {counterpartyLabel}: <strong>{counterparty?.fullName || 'Student'}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <Briefcase className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
              {formatPaiseToINR(order.priceSnapshot?.totalPaise, { compactWholeRupees: true })}
            </span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
              {order.expectedDeliveryAt
                ? `Due: ${formatISTTimestamp(order.expectedDeliveryAt)}`
                : `Requested: ${formatISTTimestamp(order.requestedAt || order.createdAt)}`}
            </span>
          </div>

          {viewAs === 'provider' && order.requirements?.description && (
            <p className="line-clamp-2 max-w-2xl rounded-lg bg-neutral-50 px-3 py-1.5 text-xs text-neutral-600">
              <strong>Requirements:</strong> {order.requirements.description}
            </p>
          )}

          {['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(order.status) &&
            order.holdExpiresAt && (
              <p className="text-[11px] font-medium text-neutral-700">
                Hold expires (IST): {formatISTTimestamp(order.holdExpiresAt)}
              </p>
            )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Link
            to={`/dashboard/service-orders/${order.id}`}
            className="inline-flex items-center gap-1 rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            View Order
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
