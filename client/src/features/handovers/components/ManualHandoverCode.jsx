import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Button } from '../../../components/ui/Button.jsx';
import { FormField } from '../../../components/ui/FormField.jsx';
import { Input } from '../../../components/ui/Input.jsx';

export function ManualHandoverCode({
  label = 'Manual Handover Code',
  buttonLabel = 'Confirm Handover',
  placeholder = 'Paste CAMPUSX:PICKUP:... or raw handover token',
  isSubmitting = false,
  onSubmitCode,
}) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    const trimmed = code.trim();
    if (trimmed.length < 16) {
      setError('Please enter the complete handover code provided by the counterparty.');
      return;
    }
    setError('');
    await onSubmitCode(trimmed);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      <FormField
        label={label}
        htmlFor="manual-handover-code-input"
        error={error}
        hint="Works with either the full CAMPUSX QR string or the raw manual fallback token."
      >
        <Input
          id="manual-handover-code-input"
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            if (error) setError('');
          }}
          placeholder={placeholder}
          error={Boolean(error)}
        />
      </FormField>
      <Button type="submit" variant="primary" size="sm" isLoading={isSubmitting}>
        <KeyRound className="h-4 w-4" aria-hidden="true" />
        {buttonLabel}
      </Button>
    </form>
  );
}
