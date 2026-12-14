export function Card({ children, className = '', padded = true, ...props }) {
  return (
    <div
      className={[
        'min-w-0 rounded-xl border border-outline bg-surface shadow-card',
        padded ? 'p-5 sm:p-6' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
