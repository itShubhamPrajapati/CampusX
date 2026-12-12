import { RentalPagination } from '../../rentals/components/RentalPagination.jsx';

export function ServicePagination({ meta, onPageChange }) {
  return <RentalPagination meta={meta} onPageChange={onPageChange} />;
}
