export const MARKETPLACE_CATEGORY_OPTIONS = [
  { value: 'ALL', label: 'All Categories' },
  { value: 'ACADEMIC', label: 'Academic & Books' },
  { value: 'LABORATORY', label: 'Laboratory' },
  { value: 'ENGINEERING', label: 'Engineering' },
  { value: 'PHOTOGRAPHY', label: 'Photography' },
  { value: 'ELECTRONICS', label: 'Electronics' },
  { value: 'STATIONERY', label: 'Stationery & Kits' },
  { value: 'MERCHANDISE', label: 'Campus Merch' },
  { value: 'HOSTEL', label: 'Hostel & Dorm' },
  { value: 'SPORTS', label: 'Sports' },
  { value: 'OTHER', label: 'Other' },
];

export const PRODUCT_CONDITION_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'LIKE_NEW', label: 'Like New' },
  { value: 'GOOD', label: 'Good' },
  { value: 'FAIR', label: 'Fair' },
];

export const STUDENT_CONDITION_OPTIONS = PRODUCT_CONDITION_OPTIONS.filter(
  (c) => c.value !== 'NEW'
);

export const LISTING_TYPE_OPTIONS = [
  { value: 'SALE', label: 'Buy Only (Sale)' },
  { value: 'RENT', label: 'Rent Only' },
  { value: 'SALE_AND_RENT', label: 'Buy & Rent' },
];

export const MARKETPLACE_SORT_OPTIONS = [
  { value: 'newest', label: 'Newest First' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
];

export const FULFILLMENT_METHOD_OPTIONS = [
  { value: 'CAMPUS_PICKUP', label: 'Campus Peer Pickup' },
  { value: 'COLLEGE_STORE_COUNTER', label: 'Official College Store Counter' },
];

export function formatCategoryLabel(category) {
  return (
    MARKETPLACE_CATEGORY_OPTIONS.find((item) => item.value === category)?.label ||
    category ||
    'Other'
  );
}

export function formatConditionLabel(condition) {
  return (
    PRODUCT_CONDITION_OPTIONS.find((item) => item.value === condition)?.label ||
    condition ||
    'Good'
  );
}

export function formatListingTypeLabel(listingType) {
  switch (listingType) {
    case 'SALE':
      return 'FOR SALE';
    case 'SALE_AND_RENT':
      return 'BUY OR RENT';
    case 'RENT':
    default:
      return 'FOR RENT';
  }
}

export function formatSellerTypeLabel(sellerType, storeName = '') {
  if (sellerType === 'COLLEGE') {
    return storeName || 'Official College Store';
  }
  return 'Peer Student';
}

export function rupeesToPaise(rupeesValue) {
  if (rupeesValue === '' || rupeesValue === null || rupeesValue === undefined) {
    return null;
  }
  const numeric = Number(rupeesValue);
  if (!Number.isFinite(numeric)) return null;
  return Math.round(numeric * 100);
}

export function paiseToRupeesInput(paise) {
  if (!Number.isInteger(paise)) return '';
  return String(paise / 100);
}
