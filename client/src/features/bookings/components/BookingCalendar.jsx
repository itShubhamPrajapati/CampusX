import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../../components/ui/Button.jsx';
import { ErrorState } from '../../../components/ui/ErrorState.jsx';
import { Spinner } from '../../../components/ui/Spinner.jsx';
import {
  addMonthsToYearMonth,
  diffCalendarDays,
  doesRangeOverlapBlocked,
  formatReadableDate,
  getCampusTodayString,
  getMonthBounds,
  getMonthGridDays,
  getMonthLabel,
  isDateStartBlocked,
  parseYearMonth,
} from '../bookingDateUtils.js';
import {
  useAvailabilityCalendarQuery,
  useAvailabilityCheckQuery,
  useCreateBookingMutation,
} from '../bookingHooks.js';
import { generateIdempotencyKey } from '../bookingSchemas.js';
import { BookingSummary } from './BookingSummary.jsx';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function BookingCalendar({ item }) {
  const navigate = useNavigate();
  const initialToday = getCampusTodayString();
  const initialYm = parseYearMonth(initialToday);

  const [viewYear, setViewYear] = useState(initialYm.year);
  const [viewMonth0, setViewMonth0] = useState(initialYm.monthIndex0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectionError, setSelectionError] = useState('');
  const [idempotencyState, setIdempotencyState] = useState({ signature: '', key: '' });

  const { fromDate, toDate } = useMemo(
    () => getMonthBounds(viewYear, viewMonth0),
    [viewYear, viewMonth0]
  );

  const calendarQuery = useAvailabilityCalendarQuery(item.id, { fromDate, toDate });
  const timeZone = calendarQuery.data?.data?.timeZone || 'Asia/Kolkata';
  const todayStr = getCampusTodayString(timeZone);
  const blockedRanges = useMemo(
    () => calendarQuery.data?.data?.blockedRanges || [],
    [calendarQuery.data]
  );
  const isBookable = item.status === 'ACTIVE' && (calendarQuery.data?.data?.bookable ?? true);

  const rentalDays = useMemo(() => {
    if (!startDate || !endDate) return 0;
    return diffCalendarDays(startDate, endDate);
  }, [startDate, endDate]);

  const durationValid =
    rentalDays > 0 &&
    rentalDays >= (item.minRentalDays ?? 1) &&
    rentalDays <= (item.maxRentalDays ?? 30);

  const shouldCheckExact = Boolean(startDate && endDate && durationValid && isBookable);
  const checkQuery = useAvailabilityCheckQuery(
    item.id,
    { startDate, endDate },
    { enabled: shouldCheckExact }
  );

  const createBookingMutation = useCreateBookingMutation();

  const gridCells = useMemo(
    () => getMonthGridDays(viewYear, viewMonth0),
    [viewYear, viewMonth0]
  );

  function updateIdempotencyForRange(nextStart, nextEnd) {
    if (!nextStart || !nextEnd) {
      setIdempotencyState({ signature: '', key: '' });
      return;
    }
    const sig = `${item.id}|${nextStart}|${nextEnd}`;
    setIdempotencyState((prev) =>
      prev.signature === sig ? prev : { signature: sig, key: generateIdempotencyKey() }
    );
  }

  function handleClearStart() {
    setStartDate('');
    setEndDate('');
    setSelectionError('');
    updateIdempotencyForRange('', '');
  }

  function handleClearReturn() {
    setEndDate('');
    setSelectionError('');
    updateIdempotencyForRange('', '');
  }

  function handleDayClick(dateStr) {
    setSelectionError('');

    if (!startDate || (startDate && endDate)) {
      if (dateStr < todayStr || isDateStartBlocked(dateStr, blockedRanges)) {
        return;
      }
      setStartDate(dateStr);
      setEndDate('');
      updateIdempotencyForRange('', '');
      return;
    }

    // Selecting return date
    if (dateStr <= startDate) {
      if (dateStr >= todayStr && !isDateStartBlocked(dateStr, blockedRanges)) {
        setStartDate(dateStr);
        setEndDate('');
        updateIdempotencyForRange('', '');
      }
      return;
    }

    if (doesRangeOverlapBlocked(startDate, dateStr, blockedRanges)) {
      setSelectionError('Selected range overlaps an existing reservation. Choose earlier return date.');
      return;
    }

    const days = diffCalendarDays(startDate, dateStr);
    if (days < (item.minRentalDays ?? 1)) {
      setSelectionError(
        `Minimum rental duration is ${item.minRentalDays} ${item.minRentalDays === 1 ? 'day' : 'days'}.`
      );
      return;
    }
    if (days > (item.maxRentalDays ?? 30)) {
      setSelectionError(`Maximum rental duration is ${item.maxRentalDays} days.`);
      return;
    }

    setEndDate(dateStr);
    updateIdempotencyForRange(startDate, dateStr);
  }

  async function handleRequestBooking() {
    if (!startDate || !endDate || !checkQuery.data?.data?.available) return;

    const sig = `${item.id}|${startDate}|${endDate}`;
    const key =
      idempotencyState.signature === sig && idempotencyState.key
        ? idempotencyState.key
        : generateIdempotencyKey();

    if (idempotencyState.signature !== sig) {
      setIdempotencyState({ signature: sig, key });
    }

    try {
      const response = await createBookingMutation.mutateAsync({
        itemId: item.id,
        startDate,
        endDate,
        idempotencyKey: key,
      });

      const createdBooking = response?.data?.booking;
      toast.success(`Booking ${createdBooking?.bookingNumber || ''} requested!`);
      if (createdBooking?.id) {
        navigate(`/dashboard/bookings/${createdBooking.id}`);
      } else {
        navigate('/dashboard/bookings');
      }
    } catch (error) {
      if (error?.status === 409) {
        toast.error(
          error.message || 'Those dates were just reserved by another student. Please choose other dates.'
        );
        setSelectionError(
          error.message || 'Dates are no longer available. Availability has been refreshed.'
        );
        setEndDate('');
        setIdempotencyState({ signature: '', key: '' });
        calendarQuery.refetch();
      } else {
        toast.error(error?.message || 'Unable to submit booking request.');
      }
    }
  }

  const minMonthBound = parseYearMonth(initialToday);
  const isAtCurrentMonth =
    viewYear === minMonthBound.year && viewMonth0 === minMonthBound.monthIndex0;

  if (!isBookable) {
    return (
      <div className="cx-glass rounded-xl p-5 text-sm text-on-surface">
        <p className="font-semibold">Booking Unavailable</p>
        <p className="mt-1 text-xs text-secondary-text">
          This listing is currently {item.status.toLowerCase()} and cannot receive new booking
          requests.
        </p>
      </div>
    );
  }

  const checkResult = checkQuery.data?.data;
  const canSubmit =
    Boolean(startDate && endDate && durationValid && checkResult?.available) &&
    !checkQuery.isFetching &&
    !createBookingMutation.isPending;

  let disabledReason = '';
  if (!canSubmit && !createBookingMutation.isPending) {
    if (!startDate) {
      disabledReason = 'Select an available start date above to begin your booking.';
    } else if (!endDate) {
      disabledReason = selectionError
        ? 'Adjust your return date to resolve the message above.'
        : `Select a return date (${item.minRentalDays ?? 1}–${item.maxRentalDays ?? 30} days).`;
    } else if (!durationValid) {
      disabledReason = `Choose a rental duration between ${item.minRentalDays ?? 1} and ${item.maxRentalDays ?? 30} days.`;
    } else if (checkQuery.isFetching) {
      disabledReason = 'Verifying live availability and pricing for your selected dates…';
    } else if (checkQuery.isError) {
      disabledReason = 'Availability could not be verified. Click Retry above to continue.';
    } else if (checkResult && !checkResult.available) {
      disabledReason = checkResult.message || 'Selected dates are unavailable.';
    }
  }

  return (
    <div className="cx-glass space-y-4 rounded-xl p-5 shadow-card sm:p-6">
      <div className="flex items-center justify-between border-b border-outline pb-3">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <h2 className="font-display text-base font-bold text-on-surface">
              Select Rental Dates
            </h2>
            <p className="text-[11px] text-secondary-text">
              Return date is exclusive [start, return) • {timeZone}
            </p>
          </div>
        </div>
      </div>

      {/* Month Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={isAtCurrentMonth}
          onClick={() => {
            const prev = addMonthsToYearMonth(viewYear, viewMonth0, -1);
            setViewYear(prev.year);
            setViewMonth0(prev.monthIndex0);
          }}
          className="rounded-lg border border-outline bg-surface p-1.5 text-on-surface hover:bg-surface-container-low disabled:opacity-40"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <span className="font-display text-sm font-bold text-on-surface">
          {getMonthLabel(viewYear, viewMonth0)}
        </span>

        <button
          type="button"
          onClick={() => {
            const next = addMonthsToYearMonth(viewYear, viewMonth0, 1);
            setViewYear(next.year);
            setViewMonth0(next.monthIndex0);
          }}
          className="rounded-lg border border-outline bg-surface p-1.5 text-on-surface hover:bg-surface-container-low"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {/* Calendar Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-secondary-text">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border border-outline-variant bg-surface" aria-hidden="true" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-outline-variant" aria-hidden="true" />
          Reserved
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-primary" aria-hidden="true" />
          Selected
        </span>
      </div>
      <p className="text-[11px] text-secondary-text">
        Reserved and past dates cannot be selected. Return date is exclusive (you do not pay for
        the return morning).
      </p>

      {calendarQuery.isLoading ? (
        <Spinner label="Loading availability calendar..." />
      ) : calendarQuery.isError ? (
        <ErrorState
          title="Could Not Load Availability"
          message={calendarQuery.error?.message}
          onRetry={() => calendarQuery.refetch()}
        />
      ) : (
        <div className="space-y-1.5">
          <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-neutral-500">
            {WEEKDAYS.map((dayName) => (
              <div key={dayName} className="py-1">
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {gridCells.map((cell, idx) => {
              if (!cell) {
                return <div key={`empty-${idx}`} className="h-9" />;
              }

              const { dateStr, day } = cell;
              const isPast = dateStr < todayStr;
              const isBlockedStart = isDateStartBlocked(dateStr, blockedRanges);
              const isSelectedStart = dateStr === startDate;
              const isSelectedEnd = dateStr === endDate;
              const isInSelectedRange =
                Boolean(startDate && endDate) && dateStr > startDate && dateStr < endDate;

              // When choosing a return date, allow clicking a valid return boundary even if it's the start of someone else's future booking!
              const selectingReturn = Boolean(startDate && !endDate);
              const disabledAsStart = isPast || isBlockedStart;
              const disabledAsReturn =
                isPast ||
                dateStr < startDate ||
                (dateStr > startDate && doesRangeOverlapBlocked(startDate, dateStr, blockedRanges));

              const isDisabled = selectingReturn
                ? dateStr === startDate
                  ? false
                  : disabledAsReturn && isBlockedStart
                : disabledAsStart;

              let cellClass =
                'border-outline bg-surface text-on-surface hover:border-primary/40 hover:bg-background';

              if (isSelectedStart || isSelectedEnd) {
                cellClass = 'border-primary bg-primary text-on-primary font-bold shadow-sm';
              } else if (isInSelectedRange) {
                cellClass = 'border-outline-variant bg-secondary-container text-on-surface font-semibold';
              } else if (isPast) {
                cellClass = 'border-transparent bg-background text-outline-variant cursor-not-allowed';
              } else if (isBlockedStart) {
                cellClass = 'border-outline bg-secondary-container text-secondary-text line-through';
              }

              return (
                <button
                  key={dateStr}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => handleDayClick(dateStr)}
                  aria-label={`${dateStr}${isBlockedStart ? ' (Reserved)' : isPast ? ' (Past)' : ' (Available)'}`}
                  aria-pressed={isSelectedStart || isSelectedEnd || isInSelectedRange}
                  className={`h-9 rounded-lg border text-xs tabular-nums transition-colors ${cellClass} ${
                    isDisabled ? 'cursor-not-allowed opacity-70' : ''
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Dates Summary & Clear Controls */}
      <div className="grid grid-cols-2 gap-2 rounded-lg border border-outline bg-background p-3 text-xs">
        <div>
          <div className="flex items-center justify-between">
            <span className="text-secondary-text">Start Date</span>
            {startDate && (
              <button
                type="button"
                onClick={handleClearStart}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
          <p className="mt-0.5 font-semibold text-on-surface">
            {startDate ? formatReadableDate(startDate) : 'Pick start date'}
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between">
            <span className="text-secondary-text">Return Date</span>
            {endDate && (
              <button
                type="button"
                onClick={handleClearReturn}
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary hover:underline"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Clear
              </button>
            )}
          </div>
          <p className="mt-0.5 font-semibold text-on-surface">
            {endDate ? formatReadableDate(endDate) : 'Pick return date'}
          </p>
        </div>
      </div>

      {selectionError && (
        <div
          role="alert"
          className="rounded-lg border border-primary/40 bg-secondary-container px-3.5 py-2.5 text-xs font-medium text-on-surface"
        >
          {selectionError}
        </div>
      )}

      {shouldCheckExact && checkQuery.isFetching && (
        <Spinner size="sm" label="Checking exact availability & pricing..." />
      )}

      {shouldCheckExact && checkQuery.isError && (
        <ErrorState
          title="Availability Check Failed"
          message={checkQuery.error?.message}
          onRetry={() => checkQuery.refetch()}
        />
      )}

      {shouldCheckExact && checkResult && !checkResult.available && (
        <div
          role="alert"
          className="rounded-lg border border-primary/40 bg-secondary-container px-3.5 py-2.5 text-xs font-medium text-on-surface"
        >
          {checkResult.message || 'Selected dates are unavailable.'}
        </div>
      )}

      {shouldCheckExact && checkResult?.available && (
        <BookingSummary
          startDate={startDate}
          endDate={endDate}
          rentalDays={checkResult.rentalDays}
          perDayPaise={item.pricing?.perDayPaise}
          priceEstimate={checkResult.priceEstimate}
          timeZone={checkResult.timeZone}
        />
      )}

      <div className="space-y-2">
        <Button
          type="button"
          className="w-full"
          disabled={!canSubmit}
          isLoading={createBookingMutation.isPending}
          onClick={handleRequestBooking}
        >
          Request Booking
        </Button>

        {disabledReason && (
          <p role="status" className="text-center text-xs font-medium text-secondary-text">
            {disabledReason}
          </p>
        )}
      </div>

      <p className="text-center text-[11px] text-secondary-text">
        No payment is collected yet. Owner approval reserves dates until checkout.
      </p>
    </div>
  );
}
