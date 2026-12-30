// Pure in-memory recently viewed store.
// Intentionally avoids localStorage/sessionStorage to honor CampusX's DPDP Privacy Notice.

const MAX_ITEMS = 6;

const listeners = new Set();

let state = {
  userId: null,
  enabled: true,
  items: [],
};

function notify() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeRecentlyViewed(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getRecentlyViewedSnapshot() {
  return state;
}

export function ensureRecentlyViewedUser(userId) {
  const normalized = userId ? String(userId) : 'guest';
  if (state.userId !== normalized) {
    state = {
      userId: normalized,
      enabled: state.enabled,
      items: [],
    };
    notify();
  }
}

export function recordRecentlyViewed(item, userId = null, mode = 'product') {
  if (!item?.id) return;
  const normalizedUser = userId ? String(userId) : state.userId || 'guest';
  if (state.userId !== normalizedUser) {
    state = { userId: normalizedUser, enabled: state.enabled, items: [] };
  }
  if (!state.enabled) return;

  const entry = {
    id: String(item.id),
    title: String(item.title || 'CampusX Listing'),
    href: mode === 'rental' ? `/rentals/${item.id}` : `/products/${item.id}`,
    thumbnailUrl: item.images?.[0]?.url || null,
    sellerType: item.sellerType || 'STUDENT',
    listingType: item.listingType || (mode === 'rental' ? 'RENT' : 'SALE'),
    salePricePaise: Number.isInteger(item.salePricePaise) ? item.salePricePaise : null,
    perDayPaise: Number.isInteger(item.pricing?.perDayPaise) ? item.pricing.perDayPaise : null,
    viewedAt: Date.now(),
  };

  const deduped = state.items.filter((existing) => existing.id !== entry.id);
  state = {
    ...state,
    items: [entry, ...deduped].slice(0, MAX_ITEMS),
  };
  notify();
}

export function clearRecentlyViewed() {
  state = {
    ...state,
    items: [],
  };
  notify();
}

export function setRecentlyViewedEnabled(nextEnabled) {
  const enabled = Boolean(nextEnabled);
  state = {
    ...state,
    enabled,
    items: enabled ? state.items : [],
  };
  notify();
}
