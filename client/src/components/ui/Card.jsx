export function Card({ children, className = '', padded = true, ...props }) {
  return (
    <div
      className={[
        'rounded-xl border border-outline bg-surface/80 shadow-card backdrop-blur-md',
        padded ? 'p-5 sm:p-6' : '',
        className,
      ].join(' ')}
      {...props}
    >
      {children}
    </div>
  );
}
