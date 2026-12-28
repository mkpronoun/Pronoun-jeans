// Lightweight GA4 + optional Meta Pixel event helper.
// GA4 is loaded in index.html (measurement ID G-PQ96CV0LTC).
// Meta Pixel loads ONLY when VITE_META_PIXEL_ID is set to a real numeric Pixel ID
// in the deployment environment — never ships a placeholder ID.
// Fails silently if blocked by ad blockers or unavailable during SSR/tests.

function emit(eventName, params = {}) {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('event', eventName, params);
  }
}

function fbqTrack(eventName, params = {}) {
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
    window.fbq('track', eventName, params);
  }
}

export function initMetaPixel() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.__pnMetaPixelLoaded) return true;

  const pixelId = String(import.meta?.env?.VITE_META_PIXEL_ID || '').trim();
  if (!/^\d{5,20}$/.test(pixelId)) return false;

  window.__pnMetaPixelLoaded = true;
  if (!window.fbq) {
    const n = function (...args) {
      if (n.callMethod) n.callMethod.apply(n, args);
      else n.queue.push(args);
    };
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    window.fbq = n;

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://connect.facebook.net/en_US/fbevents.js';
    const firstScript = document.getElementsByTagName('script')[0];
    if (firstScript?.parentNode) firstScript.parentNode.insertBefore(script, firstScript);
    else document.head.appendChild(script);
  }

  window.fbq('init', pixelId);
  window.fbq('track', 'PageView');
  return true;
}

export function isMetaPixelConfigured() {
  const pixelId = String(import.meta?.env?.VITE_META_PIXEL_ID || '').trim();
  return /^\d{5,20}$/.test(pixelId);
}

export function trackWhatsAppClick({ source = 'site', productName = '', productId = '' } = {}) {
  emit('generate_lead', {
    method: 'whatsapp',
    source,
    ...(productId ? { item_id: String(productId) } : {}),
    ...(productName ? { item_name: productName } : {}),
  });
  fbqTrack('Lead', {
    content_category: 'whatsapp',
    ...(productName ? { content_name: productName } : { content_name: source }),
    ...(productId ? { content_ids: [String(productId)], content_type: 'product' } : {}),
  });
}

export function trackProductView(product) {
  if (!product) return;
  const itemId = String(product.code || product.id || product.slug || '');
  const category = product.category_name || product.category?.name || '';
  emit('view_item', {
    currency: 'INR',
    items: [
      {
        item_id: itemId,
        item_name: product.name || '',
        item_category: category,
      },
    ],
  });
  fbqTrack('ViewContent', {
    content_ids: itemId ? [itemId] : undefined,
    content_name: product.name || '',
    content_category: category,
    content_type: 'product',
    currency: 'INR',
  });
}

export function trackAddToCart({ product, items = [] }) {
  if (!product) return;
  const quantity = items.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0) || 1;
  const itemId = String(product.code || product.id || product.slug || '');
  const category = product.category_name || product.category?.name || '';
  emit('add_to_cart', {
    currency: 'INR',
    items: [
      {
        item_id: itemId,
        item_name: product.name || '',
        item_category: category,
        quantity,
      },
    ],
  });
  fbqTrack('AddToCart', {
    content_ids: itemId ? [itemId] : undefined,
    content_name: product.name || '',
    content_category: category,
    content_type: 'product',
    num_items: quantity,
    currency: 'INR',
  });
}

export function trackContactSubmit() {
  emit('generate_lead', { method: 'contact_form', source: 'contact_page' });
  fbqTrack('Lead', { content_category: 'contact_form', content_name: 'contact_page' });
}

export function trackOrderPlaced(orderId, method = 'unknown') {
  emit('purchase', {
    ...(orderId ? { transaction_id: String(orderId) } : {}),
    currency: 'INR',
    payment_type: method,
  });
  // Wholesale prices are never invented here; order value can be passed later
  // when checkout exposes settled order totals to the tracking layer.
  fbqTrack('Purchase', {
    ...(orderId ? { order_id: String(orderId) } : {}),
    currency: 'INR',
    content_category: method,
  });
}

export function trackAiChatOpen() {
  emit('ai_chat_open', { source: 'floating_assistant' });
}

export function trackAiChatQuery(query = '') {
  const clean = String(query).trim();
  emit('ai_chat_query', {
    query_length: clean.length,
    query_preview: clean.slice(0, 60),
  });
}

export function trackSocialPostGenerated(channelId = '') {
  emit('social_post_generated', { channel: String(channelId) });
}
