import { useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, QrCode, ShieldAlert } from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { Spinner } from '../components/ui/Spinner.jsx';
import { formatReadableDate } from '../features/bookings/bookingDateUtils.js';
import { useBookingDetailsQuery } from '../features/bookings/bookingHooks.js';
import { BookingStatusBadge } from '../features/bookings/components/BookingStatusBadge.jsx';
import { DepositLedgerTimeline } from '../features/deposits/components/DepositLedgerTimeline.jsx';
import { DepositSummary } from '../features/deposits/components/DepositSummary.jsx';
import {
  useDepositByBookingQuery,
  useDepositLedgerQuery,
} from '../features/deposits/depositHooks.js';
import { DisputeForm } from '../features/disputes/components/DisputeForm.jsx';
import { useOpenDisputeMutation } from '../features/disputes/disputeHooks.js';
import { PickupQRCode } from '../features/handovers/components/PickupQRCode.jsx';
import { QRScanner } from '../features/handovers/components/QRScanner.jsx';
import { ReturnQRCode } from '../features/handovers/components/ReturnQRCode.jsx';
import {
  useConsumePickupCodeMutation,
  useConsumeReturnCodeMutation,
  useGeneratePickupTokenMutation,
  useGenerateReturnTokenMutation,
  useHandoverStatusQuery,
} from '../features/handovers/handoverHooks.js';
import { useAuth } from '../hooks/useAuth.js';

export function BookingHandover() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const bookingQuery = useBookingDetailsQuery(id);
  const handoverQuery = useHandoverStatusQuery(id, { enabled: Boolean(id) });
  const depositQuery = useDepositByBookingQuery(id, { enabled: Boolean(id) });
  const ledgerQuery = useDepositLedgerQuery(id, { enabled: Boolean(id) });

  const generatePickupMutation = useGeneratePickupTokenMutation();
  const consumePickupMutation = useConsumePickupCodeMutation();
  const generateReturnMutation = useGenerateReturnTokenMutation();
  const consumeReturnMutation = useConsumeReturnCodeMutation();
  const openDisputeMutation = useOpenDisputeMutation();

  const [issuedPickup, setIssuedPickup] = useState(null);
  const [issuedReturn, setIssuedReturn] = useState(null);
  const [showDisputeForm, setShowDisputeForm] = useState(false);

  if (bookingQuery.isLoading) {
    return <Spinner fullHeight label="Loading handover hub..." />;
  }

  if (bookingQuery.isError) {
    return (
      <div className="mx-auto max-w-xl">
        <ErrorState
          title="Could Not Load Handover Hub"
          message={bookingQuery.error?.message}
          onRetry={() => bookingQuery.refetch()}
        />
      </div>
    );
  }

  const booking = bookingQuery.data?.data?.booking;
  const deposit = depositQuery.data?.data?.deposit || null;
  const ledgerEntries = ledgerQuery.data?.data?.entries || [];
  const handoverTokens = handoverQuery.data?.data?.tokens || [];

  const isOwner = user && String(booking.ownerId) === String(user.id);
  const isRenter = user && String(booking.renterId) === String(user.id);

  async function handleGeneratePickup() {
    try {
      const res = await generatePickupMutation.mutateAsync(booking.id);
      setIssuedPickup(res.data);
      toast.success('Pickup QR code generated.');
    } catch (error) {
      toast.error(error?.message || 'Could not generate pickup QR.');
    }
  }

  async function handleConsumePickup(code) {
    try {
      await consumePickupMutation.mutateAsync(code);
      toast.success('Pickup confirmed! Rental is now ACTIVE.');
    } catch (error) {
      toast.error(error?.message || 'Unable to confirm pickup code.');
    }
  }

  async function handleGenerateReturn() {
    try {
      const res = await generateReturnMutation.mutateAsync(booking.id);
      setIssuedReturn(res.data);
      toast.success('Return QR code generated.');
    } catch (error) {
      toast.error(error?.message || 'Could not generate return QR.');
    }
  }

  async function handleConsumeReturn(code) {
    try {
      await consumeReturnMutation.mutateAsync(code);
      toast.success('Return confirmed! Booking completed & deposit released.');
    } catch (error) {
      toast.error(error?.message || 'Unable to confirm return code.');
    }
  }

  async function handleOpenDispute(payload) {
    try {
      const res = await openDisputeMutation.mutateAsync({
        bookingId: booking.id,
        ...payload,
      });
      toast.success('Dispute opened and deposit placed under review.');
      setShowDisputeForm(false);
      if (res.data?.dispute?.id) {
        navigate(`/dashboard/disputes/${res.data.dispute.id}`);
      }
    } catch (error) {
      toast.error(error?.message || 'Unable to open dispute.');
    }
  }

  const canOpenDispute =
    (isOwner || isRenter) && ['ACTIVE', 'RETURN_REQUESTED'].includes(booking.status);

  return (
    <div className="cx-enter mx-auto max-w-4xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button as={Link} to={`/dashboard/bookings/${booking.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Booking Detail
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {canOpenDispute && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setShowDisputeForm((prev) => !prev)}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              {showDisputeForm ? 'Close Dispute Form' : 'Report Issue / Open Dispute'}
            </Button>
          )}
          <BookingStatusBadge status={booking.status} />
        </div>
      </div>

      {/* Header */}
      <div className="rounded-xl border border-outline bg-surface p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-mono text-xs font-semibold text-primary">
              {booking.bookingNumber}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-on-surface">
              QR Handover & Deposit Hub — {booking.item?.title || 'Rental Item'}
            </h2>
            <p className="mt-1 text-xs tabular-nums text-secondary-text">
              Rental Window: {formatReadableDate(booking.startDate)} →{' '}
              {formatReadableDate(booking.endDate)} ({booking.timeZone})
            </p>
          </div>
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-container text-primary">
            <QrCode className="h-7 w-7" aria-hidden="true" />
          </div>
        </div>
      </div>

      {showDisputeForm && canOpenDispute && (
        <DisputeForm
          maxDepositPaise={deposit?.heldAmountPaise ?? booking.priceSnapshot?.depositPaise ?? 0}
          isSubmitting={openDisputeMutation.isPending}
          onSubmitDispute={handleOpenDispute}
          onCancel={() => setShowDisputeForm(false)}
        />
      )}

      {/* Stage 1: CONFIRMED -> Pickup Handover */}
      {booking.status === 'CONFIRMED' && (
        <>
          {isOwner && (
            <PickupQRCode
              issuedData={issuedPickup}
              isGenerating={generatePickupMutation.isPending}
              onGenerate={handleGeneratePickup}
            />
          )}
          {isRenter && (
            <QRScanner
              title="Scan Owner's Pickup QR Code"
              description="Meet the owner on campus, inspect the item carefully, then scan their pickup QR code or paste the manual token to begin the rental."
              buttonLabel="Confirm Pickup & Start Rental"
              isSubmitting={consumePickupMutation.isPending}
              onDetectedCode={handleConsumePickup}
            />
          )}
        </>
      )}

      {/* Stage 2: ACTIVE / RETURN_REQUESTED -> Return Handover */}
      {['ACTIVE', 'RETURN_REQUESTED'].includes(booking.status) && (
        <>
          {isRenter && (
            <ReturnQRCode
              issuedData={issuedReturn}
              isGenerating={generateReturnMutation.isPending}
              onGenerate={handleGenerateReturn}
            />
          )}
          {isOwner && (
            <QRScanner
              title="Scan Renter's Return QR Code"
              description="Inspect the returned item for damage or missing accessories before scanning. Confirming return completes the rental and refunds the security deposit."
              buttonLabel="Confirm Return & Release Deposit"
              isSubmitting={consumeReturnMutation.isPending}
              onDetectedCode={handleConsumeReturn}
            />
          )}
        </>
      )}

      {/* Stage 3: DISPUTED */}
      {booking.status === 'DISPUTED' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container p-5 text-on-error-container">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
            <div>
              <p className="font-bold">Dispute Under Review</p>
              <p className="text-xs text-on-error-container/90">
                QR return confirmation is paused and the security deposit is held until campus admin
                resolution.
              </p>
            </div>
          </div>
          <Button as={Link} to="/dashboard/disputes" variant="danger" size="sm">
            Go to My Disputes
          </Button>
        </div>
      )}

      {/* Stage 4: COMPLETED */}
      {booking.status === 'COMPLETED' && (
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-container p-5 text-on-success-container">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div>
            <p className="font-bold">Rental Completed</p>
            <p className="text-xs text-on-success-container/90">
              Handover lifecycle is complete. Review the security deposit ledger below for final
              refund/forfeit accounting.
            </p>
          </div>
        </div>
      )}

      {/* Deposit Summary & Append-Only Ledger */}
      {deposit && <DepositSummary deposit={deposit} />}

      {ledgerEntries.length > 0 && (
        <div className="space-y-3 rounded-xl border border-outline bg-surface p-6">
          <h3 className="font-display text-lg font-bold text-on-surface">
            Security Deposit Audit Ledger
          </h3>
          <DepositLedgerTimeline entries={ledgerEntries} />
        </div>
      )}

      {/* Audit log of issued tokens (sanitized metadata only) */}
      {handoverTokens.length > 0 && (
        <div className="rounded-xl border border-outline bg-surface p-6">
          <h3 className="font-display text-base font-bold text-on-surface">
            Handover Token Audit Trail
          </h3>
          <div className="mt-3 space-y-2 text-xs">
            {handoverTokens.map((tok) => (
              <div
                key={tok.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-background px-3.5 py-2"
              >
                <span className="font-mono font-semibold text-on-surface">
                  {tok.type} • ****{tok.tokenHint}
                </span>
                <span className="rounded-full bg-surface-variant px-2.5 py-0.5 font-semibold text-on-surface">
                  {tok.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
