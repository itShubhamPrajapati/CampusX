import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Inbox, Info, XCircle } from 'lucide-react';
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
import {
  useAcceptBookingMutation,
  useReceivedBookingsQuery,
  useRejectBookingMutation,
} from '../features/bookings/bookingHooks.js';
import {
  BOOKING_STATUS_OPTIONS,
  rejectBookingFormSchema,
} from '../features/bookings/bookingSchemas.js';
import { RentalPagination } from '../features/rentals/components/RentalPagination.jsx';

export function IncomingBookingRequests() {
  const [statusFilter, setStatusFilter] = useState('REQUESTED');
  const [page, setPage] = useState(1);
  const [rejectingId, setRejectingId] = useState(null);

  const requestsQuery = useReceivedBookingsQuery({ status: statusFilter, page, limit: 10 });
  const acceptMutation = useAcceptBookingMutation();
  const rejectMutation = useRejectBookingMutation();

  const rejectForm = useForm({
    resolver: zodResolver(rejectBookingFormSchema),
    defaultValues: { reason: '' },
  });

  async function handleAccept(bookingId) {
    try {
      await acceptMutation.mutateAsync(bookingId);
      toast.success('Booking request accepted! Dates remain reserved while renter completes checkout.');
    } catch (error) {
      toast.error(error?.message || 'Unable to accept booking request.');
    }
  }

  async function handleRejectSubmit(values) {
    if (!rejectingId) return;
    try {
      await rejectMutation.mutateAsync({
        bookingId: rejectingId,
        reason: values.reason,
      });
      toast.success('Booking request rejected and dates released.');
      setRejectingId(null);
      rejectForm.reset();
    } catch (error) {
      toast.error(error?.message || 'Unable to reject booking request.');
    }
  }

  const bookings = requestsQuery.data?.data?.bookings || [];
  const meta = requestsQuery.data?.meta;

  return (
    <div className="cx-enter min-w-0 space-y-6">
      <div className="cx-surface flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold text-on-surface">
            Incoming Booking Requests
          </h1>
          <p className="mt-1 text-sm text-secondary-text">
            Review rental requests from fellow students for your listed equipment.
          </p>
        </div>
        <Button as={Link} to="/dashboard/listings" variant="outline" size="sm" className="shrink-0">
          Manage My Listings
        </Button>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {BOOKING_STATUS_OPTIONS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => {
              setStatusFilter(tab.value);
              setPage(1);
              setRejectingId(null);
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

      {requestsQuery.isLoading ? (
        <Spinner fullHeight label="Loading incoming booking requests..." />
      ) : requestsQuery.isError ? (
        <ErrorState
          title="Unable to Load Incoming Requests"
          message={requestsQuery.error?.message}
          onRetry={() => requestsQuery.refetch()}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={`No ${statusFilter === 'ALL' ? '' : statusFilter.toLowerCase() + ' '}requests`}
          description="Incoming student booking requests for your active rental items will appear here."
        />
      ) : (
        <div className="space-y-4">
          {bookings.map((booking) => (
            <div key={booking.id} className="space-y-2">
              <BookingCard
                booking={booking}
                viewAs="owner"
                actions={
                  booking.status === 'REQUESTED' ? (
                    <>
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        isLoading={acceptMutation.isPending && acceptMutation.variables === booking.id}
                        onClick={() => handleAccept(booking.id)}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setRejectingId((prev) => (prev === booking.id ? null : booking.id));
                          rejectForm.reset();
                        }}
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        Reject
                      </Button>
                    </>
                  ) : ['CONFIRMED', 'ACTIVE', 'RETURN_REQUESTED'].includes(booking.status) ? (
                    <Button
                      as={Link}
                      to={`/dashboard/bookings/${booking.id}/handover`}
                      variant="primary"
                      size="sm"
                    >
                      QR Handover
                    </Button>
                  ) : null
                }
              />

              {booking.status === 'ACCEPTED' && (
                <div className="flex items-center gap-2 rounded-xl border border-neutral-200 bg-neutral-50/70 px-4 py-2.5 text-xs text-neutral-800">
                  <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Reservation accepted. Waiting for the renter to complete CampusX demo checkout.
                  </span>
                </div>
              )}

              {rejectingId === booking.id && (
                <form
                  onSubmit={rejectForm.handleSubmit(handleRejectSubmit)}
                  className="space-y-3 rounded-2xl border border-neutral-200 bg-neutral-50/70 p-4"
                  noValidate
                >
                  <FormField
                    label="Rejection Reason (Optional)"
                    htmlFor={`reject-booking-${booking.id}`}
                    error={rejectForm.formState.errors.reason?.message}
                  >
                    <Input
                      id={`reject-booking-${booking.id}`}
                      placeholder="e.g. Equipment needed for upcoming exam lab"
                      error={Boolean(rejectForm.formState.errors.reason)}
                      {...rejectForm.register('reason')}
                    />
                  </FormField>
                  <div className="flex gap-2">
                    <Button
                      type="submit"
                      variant="danger"
                      size="sm"
                      isLoading={rejectMutation.isPending}
                    >
                      Confirm Rejection
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setRejectingId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </div>
          ))}

          <RentalPagination meta={meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
