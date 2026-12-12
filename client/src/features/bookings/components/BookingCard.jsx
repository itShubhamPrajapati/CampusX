import { ArrowRight, Calendar, Package, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatISTTimestamp, formatPaiseToINR, resolveMediaUrl } from '../../../utils/formatters.js';
import { formatReadableDate } from '../bookingDateUtils.js';
import { BookingStatusBadge } from './BookingStatusBadge.jsx';

export function BookingCard({ booking, viewAs = 'renter', actions = null }) {
  const counterparty = viewAs === 'owner' ? booking.renter : booking.owner;
  const counterpartyLabel = viewAs === 'owner' ? 'Renter' : 'Owner';

  return (
    <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-card sm:p-5">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div className="flex items-start gap-4">
          <div className="h-20 w-24 shrink-0 overflow-hidden rounded-xl border border-neutral-200 bg-neutral-100">
            {booking.item?.thumbnailUrl ? (
              <img
                src={resolveMediaUrl(booking.item.thumbnailUrl)}
                alt={booking.item.title}
                className="h-full w-full object-cover grayscale"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-neutral-400">
                <Package className="h-6 w-6" aria-hidden="true" />
              </div>
            )}
          </div>

          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-semibold text-brand-700">
                {booking.bookingNumber}
              </span>
              <BookingStatusBadge status={booking.status} />
            </div>

            <h3 className="font-display text-base font-bold text-neutral-900">
              <Link to={`/dashboard/bookings/${booking.id}`} className="hover:text-brand-700">
                {booking.item?.title || 'Rental Item'}
              </Link>
            </h3>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                {formatReadableDate(booking.startDate)} → {formatReadableDate(booking.endDate)} (
                {booking.rentalDays} {booking.rentalDays === 1 ? 'day' : 'days'})
              </span>
              <span className="inline-flex items-center gap-1">
                <User className="h-3.5 w-3.5 text-neutral-400" aria-hidden="true" />
                {counterpartyLabel}: <strong className="text-neutral-800">{counterparty?.fullName || 'Student'}</strong>
                {viewAs === 'owner' && counterparty?.department ? ` (${counterparty.department})` : ''}
              </span>
            </div>

            <p className="text-xs text-neutral-600">
              Rent:{' '}
              <strong className="text-neutral-900">
                {formatPaiseToINR(booking.priceSnapshot?.rentalTotalPaise, { compactWholeRupees: true })}
              </strong>{' '}
              • Deposit:{' '}
              <strong className="text-neutral-900">
                {formatPaiseToINR(booking.priceSnapshot?.depositPaise, { compactWholeRupees: true })}
              </strong>{' '}
              • Est. Total:{' '}
              <strong className="text-neutral-900">
                {formatPaiseToINR(booking.priceSnapshot?.estimatedTotalPaise, { compactWholeRupees: true })}
              </strong>
            </p>

            {['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status) &&
              booking.holdExpiresAt && (
                <p className="text-[11px] font-medium text-neutral-700">
                  Hold expires (IST): {formatISTTimestamp(booking.holdExpiresAt)}
                </p>
              )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Link
            to={`/dashboard/bookings/${booking.id}`}
            className="inline-flex items-center gap-1 rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold text-neutral-700 hover:bg-neutral-50"
          >
            View Details
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  );
}
