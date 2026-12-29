import { ProductImageGallery } from '../../../components/ui/ProductImageGallery.jsx';

export function RentalImageGallery({ images = [], title = 'Rental item', resetKey = '' }) {
  return <ProductImageGallery images={images} title={title} resetKey={resetKey} />;
}
