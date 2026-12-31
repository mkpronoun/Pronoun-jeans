import test from 'node:test';
import assert from 'node:assert/strict';

import renderHandler, { __resetRenderFallbackCache } from '../../api/render.js';

function makeRes() {
  const headers = {};
  let statusCode = 200;
  let body = '';
  return {
    setHeader(k, v) { headers[k.toLowerCase()] = String(v); },
    status(code) { statusCode = code; return this; },
    send(payload) { body = String(payload); return this; },
    get statusCode() { return statusCode; },
    get headers() { return headers; },
    get body() { return body; },
  };
}

const SHELL_HTML = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div></body></html>';

function makeProduct(slug) {
  return {
    id: 191,
    slug,
    name: 'D. NO. 1678 Oxford Linen Cargo Track Pant',
    description: 'Wholesale cargo track pant.',
    fabric_details: 'Oxford Lycra',
    category: 10,
    category_name: 'Cargo Track Pants',
    image: 'https://res.cloudinary.com/demo/image/upload/v1/media/products/1678.jpg',
    moq: 1,
    variations: [{ id: 1, color: 'Black', color_name: 'Black', size: 'L TO 3XL', pieces: 4, is_available: true, stock_quantity: 10 }],
    attributes: [],
  };
}

function mockFetch(fn) {
  const prev = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    if (String(url).endsWith('/app')) {
      return new Response(SHELL_HTML, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return fn(String(url), opts);
  };
  return () => { globalThis.fetch = prev; };
}

test('cold backend timeout returns 503 with Retry-After and NO noindex', async () => {
  __resetRenderFallbackCache();
  const restore = mockFetch(async () => {
    const err = new Error('aborted');
    err.name = 'AbortError';
    throw err;
  });
  try {
    const res = makeRes();
    await renderHandler(
      { headers: { host: 'www.pronounjeans.com' }, query: { page: 'product', slug: 'd-no-1678-cold-timeout' } },
      res,
    );
    assert.equal(res.statusCode, 503);
    assert.equal(res.headers['retry-after'], '120');
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-render-fallback'], 'backend-unavailable');
    assert.doesNotMatch(res.body, /noindex/i);
  } finally {
    restore();
  }
});

test('backend 500 after a successful render serves stale cached HTML without noindex', async () => {
  __resetRenderFallbackCache();
  const slug = 'd-no-1678-pro-noun-mens-oxford-linen-cargo-track-pant';
  let fail = false;
  const restore = mockFetch(async (url) => {
    if (fail) {
      return new Response('Internal Server Error', { status: 500 });
    }
    if (url.includes('/categories/')) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify(makeProduct(slug)), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  try {
    const first = makeRes();
    await renderHandler({ headers: { host: 'www.pronounjeans.com' }, query: { page: 'product', slug } }, first);
    assert.equal(first.statusCode, 200);
    assert.match(first.body, /D\. NO\. 1678 Oxford Linen Cargo Track Pant/);
    assert.doesNotMatch(first.body, /noindex/i);

    fail = true;
    const second = makeRes();
    await renderHandler({ headers: { host: 'www.pronounjeans.com' }, query: { page: 'product', slug } }, second);
    assert.equal(second.statusCode, 200);
    assert.equal(second.headers['x-render-fallback'], 'stale-cache');
    assert.match(second.body, /D\. NO\. 1678 Oxford Linen Cargo Track Pant/);
    assert.doesNotMatch(second.body, /noindex/i);
  } finally {
    restore();
  }
});

test('confirmed backend 404 still returns HTTP 404 with noindex', async () => {
  __resetRenderFallbackCache();
  const restore = mockFetch(async (url) => {
    if (url.includes('/categories/')) {
      return new Response(JSON.stringify([]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return new Response('Not found', { status: 404 });
  });
  try {
    const res = makeRes();
    await renderHandler(
      { headers: { host: 'www.pronounjeans.com' }, query: { page: 'product', slug: 'definitely-does-not-exist' } },
      res,
    );
    assert.equal(res.statusCode, 404);
    assert.match(res.body, /<meta name="robots" content="noindex, nofollow"/i);
    assert.match(res.body, /Ye page nahi mila/);
    assert.match(res.body, /href="\/catalog"/);
    assert.match(res.body, /href="\/contact"/);
    assert.match(res.body, /https:\/\/wa\.me\//);
  } finally {
    restore();
  }
});

test('unknown catch-all URL returns branded 404 with header/footer and noindex without calling backend', async () => {
  __resetRenderFallbackCache();
  let backendCalled = false;
  const restore = mockFetch(async () => {
    backendCalled = true;
    return new Response('Should not be called', { status: 500 });
  });
  try {
    const res = makeRes();
    await renderHandler(
      { headers: { host: 'www.pronounjeans.com' }, query: { page: 'notfound', path: '/some-wrong-page-xyz' } },
      res,
    );
    assert.equal(backendCalled, false);
    assert.equal(res.statusCode, 404);
    assert.match(res.body, /<meta name="robots" content="noindex, nofollow"/i);
    assert.match(res.body, /Ye page nahi mila/);
    assert.match(res.body, /PRO-NOUN/);
    assert.match(res.body, /Wholesale Catalogue/);
    assert.match(res.body, /href="\/catalog"/);
    assert.match(res.body, /href="\/contact"/);
    assert.match(res.body, /https:\/\/wa\.me\//);
    assert.match(res.body, /<header>/);
    assert.match(res.body, /<footer>/);
  } finally {
    restore();
  }
});
