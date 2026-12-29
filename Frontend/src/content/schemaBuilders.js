// The site-wide entity markup: who the business is, where it is, when it is
// open. Plain functions over BUSINESS, taking the origin as an argument.
//
// Why it lives here rather than in src/config/schema.js: three places need
// this exact JSON-LD — index.html (the pre-hydration shell), the React
// /contact page, and api/render.js (the server-rendered /contact). schema.js
// imports config/site.js, which reads import.meta.env, so a Vercel function
// cannot import it; render.js therefore kept its own hand-copied contactSchema()
// and the two drifted (the function still published 10:00–18:30 after the
// hours changed). Nothing in this file touches import.meta, so all three can
// import it, and `siteUrl` is passed in instead of being read from the bundler.

import { BUSINESS, phoneE164, openDayNames } from './seoContent.js';

/** Profiles that are unambiguously this business — schema.org sameAs. */
export const SOCIAL_PROFILES = [
  'https://www.instagram.com/pronounjeans/',
  'https://www.facebook.com/pronounjeans/',
];

export const organizationId = (siteUrl) => `${siteUrl}/#organization`;
export const localBusinessId = (siteUrl) => `${siteUrl}/#localbusiness`;

/** The postal address, identical everywhere it is emitted. */
export function postalAddress() {
  return {
    '@type': 'PostalAddress',
    streetAddress: BUSINESS.streetAddress,
    addressLocality: BUSINESS.locality,
    addressRegion: BUSINESS.region,
    postalCode: BUSINESS.postalCode,
    addressCountry: BUSINESS.country,
  };
}

/**
 * Opening hours, from BUSINESS.openDays/opensAt/closesAt — the same three
 * values the visible "Mon – Sat: 11:00 AM – 8:00 PM" label is derived from.
 * Sunday is absent rather than listed as closed: an omitted day already means
 * closed to a consumer, and a second entry would be one more thing to keep in
 * step with the page copy.
 */
export function openingHours() {
  return [{
    '@type': 'OpeningHoursSpecification',
    dayOfWeek: openDayNames(BUSINESS.openDays),
    opens: BUSINESS.opensAt,
    closes: BUSINESS.closesAt,
  }];
}

/**
 * The Organization node.
 *
 * `name` is the brand, not the "legal name (brand)" line the pages now print
 * above the address: schema.org has `legalName` for the registered entity and
 * `name` for what people call it, and collapsing the two would leave Google
 * matching the Business Profile against a string no one searches for. The
 * brand's other spelling is kept in alternateName for the same reason.
 */
export function organizationSchema(siteUrl) {
  return {
    '@type': 'Organization',
    '@id': organizationId(siteUrl),
    name: BUSINESS.brand,
    legalName: BUSINESS.legalName,
    alternateName: ['Pronoun Jeans', 'pronounjeans'],
    url: `${siteUrl}/`,
    logo: {
      '@type': 'ImageObject',
      url: `${siteUrl}/logo.png`,
      width: 716,
      height: 348,
    },
    image: `${siteUrl}/og-default.jpg`,
    description: "B2B manufacturer and wholesale supplier of men's bottom-wear — cargo pants, "
      + 'travel-wear pants, trousers, formal pants, shorts and boxers — based in Ahmedabad, Gujarat.',
    email: BUSINESS.email,
    telephone: phoneE164(BUSINESS.phone),
    address: postalAddress(),
    areaServed: { '@type': 'Country', name: BUSINESS.country },
    sameAs: SOCIAL_PROFILES,
    // B2B wholesale: no change-of-mind / normal returns. Damaged or wrong
    // goods are handled via exchange within 2 calendar days (unboxing video),
    // spelled out at /refund-policy. Avoids falsely signalling free returns or
    // full refunds to Google Search / Merchant Center crawlers.
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: BUSINESS.country,
      returnPolicyCountry: BUSINESS.country,
      returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted',
      merchantReturnLink: `${siteUrl}/refund-policy`,
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'sales',
      telephone: phoneE164(BUSINESS.phone),
      email: BUSINESS.email,
      areaServed: BUSINESS.country,
      availableLanguage: ['en', 'hi', 'gu'],
    },
  };
}

/** The LocalBusiness node — the same entity, with the pin and the hours. */
export function localBusinessSchema(siteUrl) {
  return {
    '@type': 'LocalBusiness',
    '@id': localBusinessId(siteUrl),
    parentOrganization: { '@id': organizationId(siteUrl) },
    name: BUSINESS.brand,
    legalName: BUSINESS.legalName,
    url: `${siteUrl}/`,
    image: `${siteUrl}/og-default.jpg`,
    telephone: phoneE164(BUSINESS.phone),
    email: BUSINESS.email,
    priceRange: '$$',
    geo: {
      '@type': 'GeoCoordinates',
      latitude: BUSINESS.latitude,
      longitude: BUSINESS.longitude,
    },
    hasMap: BUSINESS.mapUrl,
    address: postalAddress(),
    areaServed: { '@type': 'Country', name: BUSINESS.country },
    sameAs: SOCIAL_PROFILES,
    openingHoursSpecification: openingHours(),
  };
}

/**
 * Both nodes as one @graph — what index.html carries on every route.
 * Injected at build time by the entity-jsonld plugin in vite.config.js, so
 * the shell cannot hold a stale hand-typed copy of the address or the hours.
 */
export function entityGraph(siteUrl) {
  return {
    '@context': 'https://schema.org',
    '@graph': [organizationSchema(siteUrl), localBusinessSchema(siteUrl)],
  };
}

/**
 * /contact — the same LocalBusiness entity, standalone.
 *
 * Same @id as the node in the shell, so a consumer resolves one entity rather
 * than two near-duplicates.
 */
export function contactLocalBusinessSchema(siteUrl) {
  return {
    '@context': 'https://schema.org',
    ...localBusinessSchema(siteUrl),
  };
}

/** Absolute, deduped, http(s)-only image list. */
function imageList(...candidates) {
  const seen = new Set();
  return candidates
    .flat()
    .filter((url) => typeof url === 'string' && /^https?:\/\//.test(url))
    .filter((url) => (seen.has(url) ? false : seen.add(url)))
    .slice(0, 8);
}

/**
 * VideoObject entries for a product's gallery videos.
 * Only emitted when required fields (poster_url, created_at) are present.
 */
function productVideoSchema(product) {
  return (product.library_media ?? [])
    .filter((att) => att.media?.media_type === 'video')
    .map((att) => att.media)
    .filter((media) => media.poster_url && media.created_at)
    .map((media) => {
      const name = media.title || media.alt_text
        || `${product.name} — product video`;
      const video = {
        '@type': 'VideoObject',
        name,
        description: media.alt_text || name,
        thumbnailUrl: media.poster_url,
        uploadDate: media.created_at,
        contentUrl: media.url,
      };
      if (media.duration) video.duration = `PT${Math.round(media.duration)}S`;
      return video;
    });
}

/**
 * /product/:slug — Product plus a single B2B Offer (shared by React & SSR).
 *
 * Intentionally omits price because wholesale rates are gated behind B2B login
 * (anonymous API callers receive null for b2b_price/set_price). Emitting this
 * server-side in api/render.js ensures crawlers immediately see brand, sku,
 * images, description, availability, and MOQ even before React hydrates.
 */
export function productSchema(siteUrl, brandName, product) {
  const base = String(siteUrl).replace(/\/+$/, '');
  const productUrl = `${base}/product/${product.slug}`;
  const variations = product.variations ?? [];
  const inStock = variations.some(
    (v) => v.is_available !== false && (v.stock_quantity ?? 0) > 0,
  );

  const images = imageList(
    product.image,
    (product.gallery_images ?? []).map((img) => img.image),
    variations.map((v) => v.image),
  );

  const description = ([product.description, product.fabric_details]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()) || (product.meta_description ?? '').trim();

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    name: product.name,
    url: productUrl,
    brand: { '@type': 'Brand', name: brandName },
    manufacturer: { '@id': organizationId(base) },
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'INR',
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      businessFunction: 'http://purl.org/goodrelations/v1#Sell',
      seller: { '@id': organizationId(base) },
      eligibleQuantity: {
        '@type': 'QuantitativeValue',
        minValue: product.moq,
        unitCode: 'C62',
      },
      eligibleCustomerType: 'http://purl.org/goodrelations/v1#Business',
    },
  };

  if (description) schema.description = description;
  if (images.length) schema.image = images;
  if (product.category_name) schema.category = product.category_name;

  const sku = variations.find((v) => v.sku)?.sku;
  if (sku) schema.sku = sku;

  const videos = productVideoSchema(product);
  if (videos.length) schema.video = videos;

  return schema;
}

/**
 * Homepage WebSite node (shared by React & SSR).
 * Intentionally omits SearchAction because filtering happens client-side
 * without a linkable search URL.
 */
export function websiteSchema(siteUrl, siteName) {
  const base = String(siteUrl).replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${base}/#website`,
    url: `${base}/`,
    name: siteName,
    inLanguage: 'en-IN',
    publisher: { '@id': organizationId(base) },
  };
}

