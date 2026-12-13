import { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';

function formatManualCodeInput(rawValue) {
  const raw = String(rawValue || '');
  const trimmed = raw.trim();
  if (trimmed.toUpperCase().startsWith('CAMPUSX:') || trimmed.length >= 24) {
    return trimmed;
  }
  const alnum = trimmed.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 10);
  if (alnum.length > 5) {
    return `${alnum.slice(0, 5)}-${alnum.slice(5)}`;
  }
  return alnum;
}

export function ManualHandoverCode({
  label = 'Enter Handover Code',
  buttonLabel = 'Confirm Handover',
  confirmActionLabel = 'Yes, Confirm Handover',
  placeholder = 'XXXXX-XXXXX',
  isSubmitting = false,
  serverError = '',
  confirmationSummary = null,
  onClearServerError,
  onSubmitCode,
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [pendingConfirmCode, setPendingConfirmCode] = useState('');

  function validateCodeValue(value) {
    const trimmed = value.trim();
    if (!trimmed) {
      return 'Please enter the handover code provided by your campus peer.';
    }
    if (trimmed.startsWith('CAMPUSX:') || trimmed.length >= 24) {
      return '';
    }
    const stripped = trimmed.replace(/[\s-]+/g, '');
    if (stripped.length !== 10) {
      return 'Enter all 10 characters of the manual fallback code (e.g. AB2CD-3EF4G) or paste the full QR payload.';
    }
    return '';
  }

  function handleChange(e) {
    const nextValue = formatManualCodeInput(e.target.value);
    setCode(nextValue);
    if (error) setError('');
    if (pendingConfirmCode) setPendingConfirmCode('');
    onClearServerError?.();
  }

  function handleStageConfirmation(e) {
    e.preventDefault();
    const validationError = validateCodeValue(code);
    if (validationError) {
      setError(validationError);
      return;
    }
    setError('');
    onClearServerError?.();
    setPendingConfirmCode(code.trim());
  }

  async function handleConfirmedSubmit() {
    if (!pendingConfirmCode || isSubmitting) return;
    try {
      await onSubmitCode(pendingConfirmCode);
      setCode('');
      setPendingConfirmCode('');
    } catch {
      setPendingConfirmCode('');
    }
  }

  const activeError = error || serverError;

  return (
    <form onSubmit={handleStageConfirmation} className="space-y-3.5" noValidate>
      <FormField
        label={label}
        htmlFor="manual-handover-code-input"
        error={activeError ? undefined : ''}
        hint="Enter the 10-character XXXXX-XXXXX manual code (hyphens & case auto-formatted) or paste the full QR token."
      >
        <Input
          id="manual-handover-code-input"
          value={code}
          onChange={handleChange}
          placeholder={placeholder}
          error={Boolean(activeError)}
          disabled={isSubmitting}
          autoComplete="off"
          spellCheck={false}
          className="min-h-[48px] text-center font-mono text-base font-bold tracking-[0.14em] sm:text-lg"
        />
      </FormField>

      {activeError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-outline-variant bg-secondary-container px-3.5 py-2.5 text-xs font-medium text-on-surface"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          <span className="min-w-0 break-words">{activeError}</span>
        </div>
      )}

      {pendingConfirmCode ? (
        <div className="space-y-3 rounded-xl border border-primary/40 bg-background p-4">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="min-w-0 flex-1 space-y-1 text-xs">
              <p className="font-bold text-on-surface">
                {confirmationSummary?.title || 'Confirm Handover Details'}
              </p>
              {confirmationSummary?.bookingNumber && (
                <p className="font-mono text-[11px] text-secondary-text">
                  Booking: {confirmationSummary.bookingNumber}
                </p>
              )}
              {confirmationSummary?.itemTitle && (
                <p className="text-on-surface">
                  Item: <strong>{confirmationSummary.itemTitle}</strong>
                </p>
              )}
              {confirmationSummary?.counterpartyLabel && confirmationSummary?.counterpartyName && (
                <p className="text-secondary-text">
                  {confirmationSummary.counterpartyLabel}:{' '}
                  <strong className="text-on-surface">
                    {confirmationSummary.counterpartyName}
                  </strong>
                </p>
              )}
              <p className="text-secondary-text">
                Code:{' '}
                <span className="font-mono font-bold text-on-surface">{pendingConfirmCode}</span>
              </p>
              {confirmationSummary?.impactNote && (
                <p className="pt-1 leading-relaxed text-secondary-text">
                  {confirmationSummary.impactNote}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="primary"
              size="md"
              isLoading={isSubmitting}
              disabled={isSubmitting}
              onClick={handleConfirmedSubmit}
              className="flex-1 sm:flex-none"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {confirmActionLabel}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              disabled={isSubmitting}
              onClick={() => setPendingConfirmCode('')}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={isSubmitting}
          className="w-full sm:w-auto"
        >
          <KeyRound className="h-4 w-4" aria-hidden="true" />
          {buttonLabel}
        </Button>
      )}
    </form>
  );
}
