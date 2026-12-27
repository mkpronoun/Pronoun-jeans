// Lightweight GA4 event helper wired to the global gtag() loaded in index.html
// (measurement ID G-PQ96CV0LTC). Fails silently if blocked by ad blockers or
// unavailable during SSR/tests.

function emit(eventName, params = {}) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventName, params);
  }
}

export function trackWhatsAppClick({ source = 'site', productName = '', productId = '' } = {}) {
  emit('generate_lead', {
    method: 'whatsapp',
    source,
    ...(productId ? { item_id: String(productId) } : {}),
    ...(productName ? { item_name: productName } : {}),
  });
}

export function trackProductView(product) {
  if (!product) return;
  emit('view_item', {
    currency: 'INR',
    items: [
      {
        item_id: String(product.code || product.id || product.slug || ''),
        item_name: product.name || '',
        item_category: product.category_name || product.category?.name || '',
      },
    ],
  });
}

export function trackAddToCart({ product, items = [] }) {
  if (!product) return;
  const quantity = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0) || 1;
  emit('add_to_cart', {
    currency: 'INR',
    items: [
      {
        item_id: String(product.code || product.id || product.slug || ''),
        item_name: product.name || '',
        item_category: product.category_name || product.category?.name || '',
        quantity,
      },
    ],
  });
}

export function trackContactSubmit() {
  emit('generate_lead', { method: 'contact_form', source: 'contact_page' });
}

export function trackOrderPlaced(orderId, method = 'unknown') {
  emit('purchase', {
    ...(orderId ? { transaction_id: String(orderId) } : {}),
    currency: 'INR',
    payment_type: method,
  });
}
