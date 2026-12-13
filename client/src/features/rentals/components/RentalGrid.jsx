import { RentalCard } from './RentalCard.jsx';

export function RentalGrid({ items }) {
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {items.map((item) => (
        <RentalCard key={item.id} item={item} />
      ))}
    </div>
  );
}
