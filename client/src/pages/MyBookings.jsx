import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarCheck, Package, XCircle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState } from '../components/ui/EmptyState.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { FormField } from '../components/ui/FormField.jsx';
import { Input } from '../components/ui/Input.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { BookingCard } from '../features/bookings/components/BookingCard.jsx';
import { getCampusTodayString } from '../features/bookings/bookingDateUtils.js';
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from '../features/bookings/bookingHooks.js';
import {
  BOOKING_STATUS_OPTIONS,
  cancelBookingFormSchema,
} from '../features/bookings/bookingSchemas.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';

export function MyBookings() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [cancellingId, setCancellingId] = useState(null);

  const bookingsQuery = useMyBookingsQuery({ status: statusFilter, page, limit: 10 });
  const cancelMutation = useCancelBookingMutation();

  const cancelForm = useForm({
    resolver: zodResolver(cancelBookingFormSchema),
    defaultValues: { reason: '' },
  });

  async function handleCancelSubmit(values) {
    if (!cancellingId) return;
    try {
      await cancelMutation.mutateAsync({
        bookingId: cancellingId,
        reason: values.reason,
      });
      toast.success('Booking cancelled and dates released.');
      setCancellingId(null);
      cancelForm.reset();
    } catch (error) {
      toast.error(error?.message || 'Unable to cancel booking.');
    }
  }

  const bookings = bookingsQuery.data?.data?.bookings || [];
  const meta = bookingsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-card sm:flex-row sm:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-neutral-900">My Rental Bookings</h2>
          <p className="mt-1 text-sm text-neutral-600">
            Track your outgoing booking requests, owner approvals, and reservation holds.
          </p>
        </div>
        <Button as={Link} to="/rentals" variant="primary" size="sm">
          <Package className="h-4 w-4" aria-hidden="true" />
          Browse Rentals
        </Button>
      </div>

      {/* Status Tabs */}
      <div className="flex flex-wrap gap-2">
        {BOOKING_STATUS_OPTIONS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
              setCancellingId(null);
            }}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors ${
              statusFilter === tab.value
                ? 'bg-brand-700 text-white shadow-sm'
                : 'border border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {bookingsQuery.isLoading ? (
        <Spinner fullHeight label="Loading your bookings..." />
      ) : bookingsQuery.isError ? (
        <ErrorState
          title="Unable to Load Bookings"
          message={bookingsQuery.error?.message}
          onRetry={() => bookingsQuery.refetch()}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={
            statusFilter === 'ALL'
              ? 'No rental bookings yet'
              : `No ${statusFilter.toLowerCase()} bookings`
          }
          description="Explore verified equipment in your college marketplace and pick available dates to request a booking."
          action={
            <Button as={Link} to="/rentals" variant="primary" size="sm">
              Browse Rental Marketplace
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const todayLocal = getCampusTodayString(booking.timeZone);
            const canCancel =
              ['REQUESTED', 'ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status) &&
              todayLocal < booking.startDate;
            const canCheckout = ['ACCEPTED', 'PAYMENT_PENDING'].includes(booking.status);
            const hasHandover = ['CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED', 'DISPUTED', 'COMPLETED'].includes(
              booking.status
            );

            return (
              <div key={booking.id} className="space-y-2">
                <BookingCard
                  booking={booking}
                  viewAs="renter"
                  actions={
                    <>
                      {canCheckout && (
                        <Button
                          as={Link}
                          to={`/dashboard/bookings/${booking.id}/checkout`}
                          variant="primary"
                          size="sm"
                        >
                          Demo Checkout
                        </Button>
                      )}
                      {hasHandover && (
                        <Button
                          as={Link}
                          to={`/dashboard/bookings/${booking.id}/handover`}
                          variant="outline"
                          size="sm"
                        >
                          QR Handover
                        </Button>
                      )}
                      {canCancel && (
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          onClick={() => {
                            setCancellingId((prev) => (prev === booking.id ? null : booking.id));
                            cancelForm.reset();
                          }}
                        >
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          Cancel Booking
                        </Button>
                      )}
                    </>
                  }
                />

                {cancellingId === booking.id && (
                  <form
                    onSubmit={cancelForm.handleSubmit(handleCancelSubmit)}
                    className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
                    noValidate
                  >
                    <FormField
                      label="Reason for Cancellation"
                      htmlFor={`cancel-reason-${booking.id}`}
                      required
                      error={cancelForm.formState.errors.reason?.message}
                    >
                      <Input
                        id={`cancel-reason-${booking.id}`}
                        placeholder="e.g. Lab schedule changed"
                        error={Boolean(cancelForm.formState.errors.reason)}
                        {...cancelForm.register('reason')}
                      />
                    </FormField>
                    <div className="flex gap-2">
                      <Button
                        type="submit"
                        variant="danger"
                        size="sm"
                        isLoading={cancelMutation.isPending}
                      >
                        Confirm Cancellation
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setCancellingId(null)}
                      >
                        Keep Booking
                      </Button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}

          <RentalPagination meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
