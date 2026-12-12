const RAZORPAY_SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let pendingScriptPromise = null;

export function loadRazorpayCheckout() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }

  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(window.Razorpay);
  }

  if (pendingScriptPromise) {
    return pendingScriptPromise;
  }

  pendingScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => {
        if (typeof window.Razorpay === 'function') {
          resolve(window.Razorpay);
        } else {
          pendingScriptPromise = null;
          reject(new Error('Razorpay Checkout SDK loaded but window.Razorpay is unavailable.'));
        }
      });
      existing.addEventListener('error', () => {
        pendingScriptPromise = null;
        reject(new Error('Failed to load Razorpay Checkout script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_SRC;
    script.async = true;
    script.onload = () => {
      if (typeof window.Razorpay === 'function') {
        resolve(window.Razorpay);
      } else {
        pendingScriptPromise = null;
        reject(new Error('Razorpay Checkout SDK loaded without exposing window.Razorpay.'));
      }
    };
    script.onerror = () => {
      pendingScriptPromise = null;
      reject(new Error('Unable to load Razorpay Checkout script. Check your network connection.'));
    };
    document.body.appendChild(script);
  });

  return pendingScriptPromise;
}

export function resetRazorpayLoaderForTests() {
  pendingScriptPromise = null;
}
