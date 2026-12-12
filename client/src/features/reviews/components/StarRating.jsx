import PeekRating from '../../../components/ui/PeekRating.jsx';

const RATING_LABELS = ['Poor', 'Fair', 'Good', 'Great', 'Superb'];

export function StarRating({
  value = 0,
  onChange = null,
  size = 'md',
  readOnly = true,
  label = 'Rating',
}) {
  const isReadOnly = readOnly || !onChange;
  const pixelSize = isReadOnly
    ? size === 'sm'
      ? 14
      : size === 'lg'
        ? 24
        : 16
    : size === 'sm'
      ? 20
      : size === 'lg'
        ? 30
        : 24;

  return (
    <PeekRating
      value={isReadOnly ? Math.round(value) : value}
      onChange={isReadOnly ? undefined : (next) => next > 0 && onChange(next)}
      readOnly={isReadOnly}
      allowClear={false}
      count={5}
      shape="star"
      labels={RATING_LABELS}
      activeColor="#111111"
      idleColor="#d4d4d4"
      tipColor="#111111"
      tipTextColor="#ffffff"
      size={pixelSize}
      lift={isReadOnly ? 0 : 6}
      magnify={isReadOnly ? 1 : 1.15}
      showTip={!isReadOnly}
      ariaLabel={isReadOnly ? `${label}: ${value} out of 5 stars` : label}
    />
  );
}
