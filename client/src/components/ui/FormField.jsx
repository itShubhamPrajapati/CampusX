export function FormField({
  label,
  htmlFor,
  required = false,
  helperText = '',
  error = '',
  children,
}) {
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={htmlFor} className="block text-sm font-medium text-on-surface">
          {label}
          {required && <span className="ml-1 font-bold text-primary">*</span>}
        </label>
      )}
      {children}
      {error ? (
        <p className="text-xs font-semibold text-primary" role="alert">
          {error}
        </p>
      ) : (
        helperText && <p className="text-xs text-secondary-text">{helperText}</p>
      )}
    </div>
  );
}
