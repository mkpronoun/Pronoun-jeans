// Pure AI-style SEO social media content generator.
// No React, no DOM, no import.meta — safe to unit-test directly with Node.
// Builds channel-native captions from live product facts without EVER leaking
// wholesale prices (b2b_price, set_price, or MRP strings from descriptions).

import {
  BRAND, BUSINESS, formatPhone, moqLabel, plainText, sizeRanges,
} from '../content/seoContent.js';

const DEFAULT_SITE = 'https://www.pronounjeans.com';

const BASE_HASHTAGS = [
  '#PronounJeans',
  '#MensWholesale',
  '#AhmedabadManufacturer',
  '#MensBottomwear',
  '#B2BApparel',
  '#WholesaleIndia',
  '#RetailersIndia',
  '#MensFashionIndia',
  '#GarmentWholesale',
  '#DirectFromManufacturer',
  '#MadeInAhmedabad',
  '#SizeSetWholesale',
];

function stripPriceMentions(text) {
  return String(text || '')
    .replace(/\bMRP\s*[:-]?\s*(?:₹|Rs\.?|INR)?\s*[\d,]+(?:\.\d+)?/gi, '')
    .replace(/(?:₹|Rs\.?|INR)\s*[\d,]+(?:\.\d+)?/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function buildProductUrl(product, siteUrl = DEFAULT_SITE) {
  const origin = String(siteUrl || DEFAULT_SITE).replace(/\/+$/, '');
  return product?.slug ? `${origin}/product/${product.slug}` : origin;
}

function buildHashtags(product, count = 5) {
  if (!count || count <= 0) return [];
  const tags = [];
  const cat = String(product?.category_name || '').replace(/[^a-zA-Z0-9]/g, '');
  if (cat) tags.push(`#${cat}Wholesale`, `#Mens${cat}`);
  const dnoMatch = String(product?.name || '').match(/D\.?\s*No\.?\s*(\d+)/i);
  if (dnoMatch) tags.push(`#DNo${dnoMatch[1]}`);
  for (const tag of BASE_HASHTAGS) {
    if (!tags.includes(tag)) tags.push(tag);
  }
  return tags.slice(0, count);
}

function clampCaption(text, maxChars) {
  const max = Math.max(100, Number(maxChars) || 1000);
  const str = String(text || '').trim();
  if (str.length <= max) return str;
  const sliced = str.slice(0, max - 1);
  const lastBreak = Math.max(sliced.lastIndexOf('\n'), sliced.lastIndexOf(' '));
  return `${(lastBreak > max * 0.6 ? sliced.slice(0, lastBreak) : sliced).trim()}…`;
}

function extractHighlights(product) {
  const fabric = stripPriceMentions(plainText(product?.fabric_details).split(/[.\n]/)[0]);
  const sizes = sizeRanges(product).slice(0, 3).join(', ');
  const colors = [...new Set((product?.variations || []).map((v) => v.color_name || v.color || '').filter(Boolean))]
    .slice(0, 5)
    .join(', ');
  const moq = moqLabel(product);
  const category = product?.category_name || "Men's Bottom-wear";
  return { fabric, sizes, colors, moq, category };
}

function buildHook({ product, tone, language, category }) {
  const name = stripPriceMentions(product?.name || BRAND);
  if (language === 'hinglish') {
    if (tone === 'offer') return `Wholesale Dhamaka Alert! ${name} ab ready stock me available hai.`;
    if (tone === 'seo_guide') return `${category} Wholesale Buyer Guide — Ahmedabad se direct factory stock: ${name}.`;
    if (tone === 'wholesale') return `Retailers & Distributors ke liye ready stock: ${name}.`;
    return `Naya Launch! ${name} — ${BRAND} ka fresh wholesale article.`;
  }
  if (tone === 'offer') return `Fresh Wholesale Drop: ${name} — ready to dispatch from Ahmedabad.`;
  if (tone === 'seo_guide') return `Wholesale ${category} from Ahmedabad Manufacturer: ${name}.`;
  if (tone === 'wholesale') return `Direct Factory Supply for Retailers & MBOs: ${name}.`;
  return `New Arrival at ${BRAND}: ${name}.`;
}

/**
 * Generates an SEO-friendly, price-safe social post tailored to one platform.
 */
export function generateSocialPost({
  product,
  channel,
  tone = 'new_arrival',
  language = 'en',
  siteUrl = DEFAULT_SITE,
} = {}) {
  if (!product || !channel) {
    return { text: '', hashtags: [], length: 0, maxChars: 0, url: DEFAULT_SITE };
  }

  const url = buildProductUrl(product, siteUrl);
  const phone = formatPhone(BUSINESS.whatsapp);
  const { fabric, sizes, colors, moq, category } = extractHighlights(product);
  const hook = buildHook({ product, tone, language, category });
  const hashtags = channel.id === 'whatsapp_channel' ? [] : buildHashtags(product, channel.hashtagsCount);
  const hashLine = hashtags.join(' ');

  // Short-form channels (X, Pinterest)
  if (channel.maxChars <= 300) {
    const shortBody = [
      hook,
      fabric ? `${fabric}.` : '',
      `MOQ: ${moq}. Pan-India dispatch.`,
      url,
      hashLine,
    ].filter(Boolean).join(' ');
    const text = clampCaption(shortBody, channel.maxChars);
    return { text, hashtags, length: text.length, maxChars: channel.maxChars, url };
  }

  const details = [
    fabric ? `• Fabric: ${fabric}` : '',
    sizes ? `• Size Set: ${sizes}` : '',
    colors ? `• Colours: ${colors}` : '',
    `• MOQ: ${moq} (B2B wholesale only)`,
    `• Dispatch: Ahmedabad, Gujarat → Pan-India`,
  ].filter(Boolean).join('\n');

  const cta = language === 'hinglish'
    ? `Order / wholesale rate ke liye login ya WhatsApp karein: ${phone}`
    : `View details or request B2B wholesale pricing: ${phone}`;

  let sections;
  if (channel.id === 'whatsapp_channel') {
    const boldHook = `*${hook}*`;
    sections = [boldHook, details, cta, `Link: ${url}`];
  } else if (channel.id === 'linkedin') {
    sections = [
      hook,
      `Designed for menswear retailers, multi-brand outlets, and distributors looking for dependable repeat-demand ${category.toLowerCase()}.`,
      details,
      `${cta}\n${url}`,
      hashLine,
    ];
  } else if (channel.id === 'pinterest') {
    sections = [
      hook,
      [fabric, sizes ? `Sizes: ${sizes}` : '', `MOQ: ${moq}`].filter(Boolean).join(' | '),
      `Manufactured in Ahmedabad by ${BRAND}.`,
      hashLine,
    ];
  } else {
    sections = [
      hook,
      details,
      cta,
      url,
      hashLine,
    ];
  }

  const raw = sections.filter(Boolean).join('\n\n');
  const text = clampCaption(raw, channel.maxChars);
  return { text, hashtags, length: text.length, maxChars: channel.maxChars, url };
}

function escapeCsvCell(value) {
  let s = String(value ?? '');
  // Neutralize spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function buildBulkCsv(rows = []) {
  const header = ['Platform', 'Category', 'Product', 'Product URL', 'Image URL', 'Caption', 'Character Count'];
  const lines = [
    header.map(escapeCsvCell).join(','),
    ...rows.map((r) => [
      r.channelName,
      r.productCategory,
      r.productName,
      r.url,
      r.imageUrl || '',
      r.text,
      r.length,
    ].map(escapeCsvCell).join(',')),
  ];
  return lines.join('\n');
}
