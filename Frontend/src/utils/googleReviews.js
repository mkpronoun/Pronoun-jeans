// Google Customer Reviews opt-in integration (Merchant Center 5331182105).
// Triggered only on the real buyer order confirmation state in Cart.jsx —
// never sends placeholder order IDs or emails.

export const MERCHANT_CENTER_ID = 5331182105;

/** Returns YYYY-MM-DD for N calendar days from today (default: 10 days). */
export function estimatedDeliveryDate(daysFromNow = 10) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Loads Google's surveyoptin widget and renders the Google Customer Reviews
 * opt-in prompt for a completed order.
 */
export function renderGoogleReviewOptIn({ orderId, email, deliveryCountry = 'IN' } = {}) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const cleanOrderId = String(orderId || '').trim();
  const cleanEmail = String(email || '').trim();
  if (!cleanOrderId || !cleanEmail || !cleanEmail.includes('@')) return false;

  const payload = {
    merchant_id: MERCHANT_CENTER_ID,
    order_id: cleanOrderId,
    email: cleanEmail,
    delivery_country: deliveryCountry,
    estimated_delivery_date: estimatedDeliveryDate(10),
  };

  const render = () => {
    try {
      if (window.gapi && typeof window.gapi.load === 'function') {
        window.gapi.load('surveyoptin', () => {
          if (window.gapi?.surveyoptin?.render) {
            window.gapi.surveyoptin.render(payload);
          }
        });
      }
    } catch {
      // Fail silently if blocked by ad blockers or network errors
    }
  };

  if (window.gapi && typeof window.gapi.load === 'function') {
    render();
    return true;
  }

  window.renderOptIn = render;
  const existing = document.getElementById('google-reviews-optin-script');
  if (!existing) {
    const script = document.createElement('script');
    script.id = 'google-reviews-optin-script';
    script.src = 'https://apis.google.com/js/platform.js?onload=renderOptIn';
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
  }
  return true;
}
