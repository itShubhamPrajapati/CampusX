export function ServiceSort({ value, onChange }) {
  return (
    <select
      aria-label="Sort campus services"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="rounded-xl border border-neutral-300 bg-white px-3.5 py-2.5 text-sm font-medium text-neutral-700"
    >
      <option value="newest">Newest First</option>
      <option value="price_asc">Price: Low to High</option>
      <option value="price_desc">Price: High to Low</option>
      <option value="delivery_fast">Fastest Delivery</option>
    </select>
  );
}
