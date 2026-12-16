import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MapPin,
  QrCode,
  Radio,
  ShieldAlert,
  User,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Button } from '../components/ui/Button.jsx';
import { ErrorState } from '../components/ui/ErrorState.jsx';
import { SkeletonCard } from '../components/ui/Skeleton.jsx';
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
import { useSocket } from '../hooks/useSocket.js';
import { formatISTTimestamp, formatPaiseToINR } from '../utils/formatters.js';

const TOKEN_AUDIT_PAGE_SIZE = 5;

function mapHandoverError(error, fallbackMessage) {
  const code = error?.code;
  if (code === 'MANUAL_CODE_EXPIRED' || code === 'HANDOVER_TOKEN_EXPIRED') {
    return error?.message || 'This handover code has expired. Generate a fresh code to continue.';
  }
  if (code === 'HANDOVER_TOKEN_USED') {
    return 'This handover code has already been used.';
  }
  if (code === 'HANDOVER_TOKEN_REVOKED') {
    return 'This code was invalidated because a newer code or dispute was created.';
  }
  if (code === 'MANUAL_CODE_MAX_ATTEMPTS' || code === 'RATE_LIMIT_EXCEEDED') {
    return (
      error?.message ||
      'Too many failed verification attempts. Wait briefly or regenerate a new code.'
    );
  }
  return error?.message || fallbackMessage;
}

export function BookingHandover() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isConnected, hasProvider } = useSocket();

  // Only poll gently when a SocketProvider is active AND temporarily disconnected.
  const fallbackPollInterval = hasProvider && !isConnected ? 30_000 : false;

  const bookingQuery = useBookingDetailsQuery(id, { refetchInterval: fallbackPollInterval });
  const handoverQuery = useHandoverStatusQuery(id, {
    enabled: Boolean(id),
    refetchInterval: fallbackPollInterval,
  });
  const depositQuery = useDepositByBookingQuery(id, {
    enabled: Boolean(id),
    refetchInterval: fallbackPollInterval,
  });
  const ledgerQuery = useDepositLedgerQuery(id, {
    enabled: Boolean(id),
    refetchInterval: fallbackPollInterval,
  });

  const generatePickupMutation = useGeneratePickupTokenMutation();
  const consumePickupMutation = useConsumePickupCodeMutation();
  const generateReturnMutation = useGenerateReturnTokenMutation();
  const consumeReturnMutation = useConsumeReturnCodeMutation();
  const openDisputeMutation = useOpenDisputeMutation();

  const [issuedPickup, setIssuedPickup] = useState(null);
  const [issuedReturn, setIssuedReturn] = useState(null);
  const [pickupVerifyError, setPickupVerifyError] = useState('');
  const [returnVerifyError, setReturnVerifyError] = useState('');
  const [showDisputeForm, setShowDisputeForm] = useState(false);
  const [visibleTokenCount, setVisibleTokenCount] = useState(TOKEN_AUDIT_PAGE_SIZE);

  if (bookingQuery.isLoading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4" aria-busy="true" aria-label="Loading handover hub">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </div>
    );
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

  const activePickupToken = handoverTokens.find(
    (tok) => tok.type === 'PICKUP' && tok.status === 'ACTIVE'
  );
  const activeReturnToken = handoverTokens.find(
    (tok) => tok.type === 'RETURN' && tok.status === 'ACTIVE'
  );

  const isOwner = user && String(booking.ownerId) === String(user.id);
  const isRenter = user && String(booking.renterId) === String(user.id);

  async function handleGeneratePickup() {
    try {
      const res = await generatePickupMutation.mutateAsync(booking.id);
      setIssuedPickup(res.data);
      toast.success('Pickup QR and manual code generated.');
    } catch (error) {
      toast.error(error?.message || 'Could not generate pickup QR.');
    }
  }

  async function handleConsumePickup(code) {
    setPickupVerifyError('');
    try {
      await consumePickupMutation.mutateAsync({ code, bookingId: booking.id });
      toast.success('Pickup confirmed! Rental is now ACTIVE.');
    } catch (error) {
      const msg = mapHandoverError(error, 'Unable to confirm pickup code.');
      setPickupVerifyError(msg);
      toast.error(msg);
      throw error;
    }
  }

  async function handleGenerateReturn() {
    try {
      const res = await generateReturnMutation.mutateAsync(booking.id);
      setIssuedReturn(res.data);
      toast.success('Return QR and manual code generated.');
    } catch (error) {
      toast.error(error?.message || 'Could not generate return QR.');
    }
  }

  async function handleConsumeReturn(code) {
    setReturnVerifyError('');
    try {
      await consumeReturnMutation.mutateAsync({ code, bookingId: booking.id });
      toast.success('Return confirmed! Booking completed & deposit released.');
    } catch (error) {
      const msg = mapHandoverError(error, 'Unable to confirm return code.');
      setReturnVerifyError(msg);
      toast.error(msg);
      throw error;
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

  const visibleTokens = handoverTokens.slice(0, visibleTokenCount);
  const remainingTokens = handoverTokens.length - visibleTokens.length;

  return (
    <div className="cx-enter mx-auto min-w-0 max-w-4xl space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <Button as={Link} to={`/dashboard/bookings/${booking.id}`} variant="ghost" size="sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Booking Detail
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {hasProvider && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-outline bg-surface px-2.5 py-1 text-[11px] font-medium text-secondary-text">
              <Radio
                className={`h-3 w-3 ${isConnected ? 'text-primary' : 'text-outline-variant'}`}
                aria-hidden="true"
              />
              {isConnected ? 'Live sync' : 'Offline fallback'}
            </span>
          )}
          {canOpenDispute && (
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={() => setShowDisputeForm((prev) => !prev)}
            >
              <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              {showDisputeForm ? 'Close Dispute Form' : 'Report Issue'}
            </Button>
          )}
          <BookingStatusBadge status={booking.status} />
        </div>
      </div>

      {/* Booking Summary Card */}
      <div className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="break-all font-mono text-xs font-semibold text-primary">
              {booking.bookingNumber}
            </p>
            <h1 className="break-words font-display text-xl font-bold text-on-surface sm:text-2xl">
              QR Handover &amp; Deposit Hub — {booking.item?.title || 'Rental Item'}
            </h1>
            <p className="text-xs tabular-nums text-secondary-text">
              Rental Window: {formatReadableDate(booking.startDate)} →{' '}
              {formatReadableDate(booking.endDate)} ({booking.timeZone})
            </p>
          </div>
          <div className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary sm:flex">
            <QrCode className="h-6 w-6" aria-hidden="true" />
          </div>
        </div>

        <div className="mt-4 grid gap-2.5 border-t border-outline pt-3 text-xs text-secondary-text sm:grid-cols-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Owner: <strong className="text-on-surface">{booking.owner?.fullName || 'Owner'}</strong>
            </span>
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              Renter:{' '}
              <strong className="text-on-surface">{booking.renter?.fullName || 'Renter'}</strong>
            </span>
          </div>
          {booking.item?.pickupLocation && (
            <div className="flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Campus Point: {booking.item.pickupLocation}</span>
            </div>
          )}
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
              activeTokenMeta={activePickupToken}
              isGenerating={generatePickupMutation.isPending}
              onGenerate={handleGeneratePickup}
            />
          )}
          {isRenter && (
            <QRScanner
              title="Verify Pickup QR or Enter Pickup Code"
              description="Meet the owner on campus, inspect the item carefully, then scan their pickup QR code or enter the short manual code below."
              manualLabel="Enter Pickup Code"
              buttonLabel="Confirm Pickup"
              confirmActionLabel="Confirm Pickup & Start Rental"
              isSubmitting={consumePickupMutation.isPending}
              serverError={pickupVerifyError}
              onClearServerError={() => setPickupVerifyError('')}
              confirmationSummary={{
                title: 'Confirm Rental Pickup',
                bookingNumber: booking.bookingNumber,
                itemTitle: booking.item?.title || 'Rental Item',
                counterpartyLabel: 'Owner',
                counterpartyName: booking.owner?.fullName || 'Item Owner',
                impactNote: 'Confirming pickup transitions this booking to ACTIVE.',
              }}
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
              activeTokenMeta={activeReturnToken}
              isGenerating={generateReturnMutation.isPending}
              onGenerate={handleGenerateReturn}
            />
          )}
          {isOwner && (
            <QRScanner
              title="Scan Return QR or Enter Return Code"
              description="Inspect the returned item before confirming. Enter the renter's 10-character XXXXX-XXXXX code below if QR scanning is unavailable."
              manualLabel="Enter Return Code"
              buttonLabel="Confirm Return"
              confirmActionLabel="Confirm Return & Release Deposit"
              isSubmitting={consumeReturnMutation.isPending}
              serverError={returnVerifyError}
              onClearServerError={() => setReturnVerifyError('')}
              confirmationSummary={{
                title: 'Confirm Item Return & Deposit Release',
                bookingNumber: booking.bookingNumber,
                itemTitle: booking.item?.title || 'Rental Item',
                counterpartyLabel: 'Renter',
                counterpartyName: booking.renter?.fullName || 'Renter',
                impactNote: `Confirming marks this rental COMPLETED and releases ${formatPaiseToINR(
                  deposit?.remainingBalancePaise ?? booking.priceSnapshot?.depositPaise ?? 0,
                  { compactWholeRupees: true }
                )} in the CampusX Virtual Deposit Ledger.`,
              }}
              onDetectedCode={handleConsumeReturn}
            />
          )}
        </>
      )}

      {/* Stage 3: DISPUTED */}
      {booking.status === 'DISPUTED' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-error/30 bg-error-container p-4 text-on-error-container sm:p-5">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-error" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-bold">Dispute Under Review</p>
              <p className="text-xs text-on-error-container/90">
                Handover return confirmation is paused and the virtual deposit hold stays frozen until campus admin resolution.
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
        <div className="flex items-start gap-3 rounded-xl border border-success/30 bg-success-container p-4 text-on-success-container sm:p-5">
          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-bold">Rental Completed</p>
            <p className="text-xs text-on-success-container/90">
              Handover lifecycle is complete. Review the CampusX Virtual Deposit Ledger below for final refund/forfeit accounting.
            </p>
          </div>
        </div>
      )}

      {/* Deposit Summary & Append-Only Ledger */}
      {deposit && <DepositSummary deposit={deposit} />}

      <div className="min-w-0 space-y-3 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-6">
        <h3 className="font-display text-base font-bold text-on-surface sm:text-lg">
          Security Deposit Audit Ledger
        </h3>
        {ledgerQuery.isLoading ? (
          <SkeletonCard lines={2} />
        ) : (
          <DepositLedgerTimeline entries={ledgerEntries} />
        )}
      </div>

      {/* Audit log of issued tokens (sanitized metadata only) */}
      <div className="min-w-0 rounded-xl border border-outline bg-surface p-4 shadow-card sm:p-6">
        <h3 className="font-display text-base font-bold text-on-surface">
          Handover Token Audit Trail
        </h3>
        {handoverQuery.isLoading ? (
          <div className="mt-3">
            <SkeletonCard lines={2} />
          </div>
        ) : handoverTokens.length === 0 ? (
          <p className="mt-3 rounded-lg border border-outline bg-background px-3.5 py-3 text-xs text-secondary-text">
            No handover codes have been generated for this booking yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2 text-xs">
            {visibleTokens.map((tok) => (
              <div
                key={tok.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-outline bg-background px-3.5 py-2.5"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="font-mono font-semibold text-on-surface">
                    {tok.type} • ****{tok.tokenHint}
                  </p>
                  <p className="text-[11px] tabular-nums text-secondary-text">
                    Issued: {formatISTTimestamp(tok.createdAt)}
                    {tok.manualAttemptCount > 0 &&
                      ` • Failed manual tries: ${tok.manualAttemptCount}/${tok.manualMaxAttempts || 5}`}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-outline bg-surface px-2.5 py-0.5 text-[11px] font-semibold text-on-surface">
                  {tok.status}
                </span>
              </div>
            ))}

            {remainingTokens > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setVisibleTokenCount((prev) => prev + TOKEN_AUDIT_PAGE_SIZE)}
              >
                Show Earlier Tokens ({remainingTokens} remaining)
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
