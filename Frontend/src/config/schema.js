// Builders for the per-page JSON-LD blocks.
//
// Kept as plain functions returning plain objects so they can be reasoned
// about — and diffed — without a render. <JsonLd> does the serialising.
//
// The site-wide Organization and LocalBusiness nodes live in index.html and
// describe the business, not the page. Anything here that refers to them does
// so by @id rather than restating them, so consumers resolve one entity
// instead of several near-duplicates.

import { SITE_URL, SITE_NAME, absoluteUrl } from './site';
import {
  contactLocalBusinessSchema as buildContactLocalBusinessSchema,
  productSchema as buildProductSchema,
  organizationId, localBusinessId,
} from '../content/schemaBuilders';

export const ORGANIZATION_ID = organizationId(SITE_URL);
export const LOCAL_BUSINESS_ID = localBusinessId(SITE_URL);

/**
 * BreadcrumbList. `trail` is [{ name, path }] from the site root inwards;
 * the last entry is the current page.
 */
export function breadcrumbSchema(trail) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: absoluteUrl(crumb.path),
    })),
  };
}

/**
 * Homepage WebSite node.
 *
 * No `potentialAction`/SearchAction: the only search on the site is the
 * in-page product filter on a category page, which has no linkable URL for a
 * query. Declaring a search endpoint that does not exist would be a lie that
 * Google would then try to use.
 */
export function websiteSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    url: `${SITE_URL}/`,
    name: SITE_NAME,
    inLanguage: 'en-IN',
    publisher: { '@id': ORGANIZATION_ID },
  };
}

/** /catalog — the collection of category pages. */
export function catalogPageSchema(categories = []) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${absoluteUrl('/catalog')}#collectionpage`,
    url: absoluteUrl('/catalog'),
    name: "Wholesale Men's Bottom-wear Catalogue",
    description:
      "Wholesale men's cargo pants, travel-wear pants, trousers, formal pants, shorts and boxers "
      + 'from Pronoun Jeans, sold in ready size sets with a minimum order of 1 set per design.',
    inLanguage: 'en-IN',
    isPartOf: { '@id': `${SITE_URL}/#website` },
    about: { '@id': ORGANIZATION_ID },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: categories.length,
      itemListElement: categories.map((category, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: category.name,
        url: absoluteUrl(`/catalog/${category.slug}`),
      })),
    },
  };
}

/** /catalog/:slug — the products within one category. */
export function categoryItemListSchema({ name, slug, products = [] }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${absoluteUrl(`/catalog/${slug}`)}#itemlist`,
    name: `Wholesale ${name}`,
    numberOfItems: products.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: products.map((product, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: product.name,
      url: absoluteUrl(`/product/${product.slug}`),
    })),
  };
}

/**
 * /product/:slug — Product plus a single Offer.
 *
 * No price, and none can leak: b2b_price and set_price come back null for
 * anonymous callers (IsVerifiedB2B gates them), which is exactly who the
 * prerenderer and every crawler are. The Offer therefore carries currency,
 * availability, business function and the MOQ, and stays silent on amount.
 * The cost is that Google will not award a Product rich result without a
 * price — the deliberate trade for not publishing wholesale rates.
 */
export function productSchema(product) {
  return buildProductSchema(SITE_URL, SITE_NAME, product);
}

/**
 * /contact — the same LocalBusiness entity as index.html.
 *
 * A thin wrapper: the builder lives in src/content/schemaBuilders.js so that
 * api/render.js, which cannot import this file, emits the identical object.
 */
export function contactLocalBusinessSchema() {
  return buildContactLocalBusinessSchema(SITE_URL);
}
