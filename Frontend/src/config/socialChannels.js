// Modular social media connector registry.
// Stored in browser localStorage under STORAGE_KEY so the owner can enable,
// edit, import/export, or add future social channels with zero code edits.
// Pre-seeded with verified Pronoun Jeans profile URLs only — unverified
// accounts stay blank until the owner adds them.

export const SOCIAL_STORAGE_KEY = 'pn_social_channels_v1';

export const DEFAULT_SOCIAL_CHANNELS = [
  {
    id: 'google_business',
    name: 'Google Business Profile',
    category: 'Local SEO',
    maxChars: 1500,
    hashtagsCount: 5,
    profileUrl: 'https://maps.app.goo.gl/s9NX16aYkiNnHcfr6',
    urlPlaceholder: 'https://maps.app.goo.gl/...',
    composerUrl: 'https://business.google.com/',
    seoTip: 'Add city keywords (Ahmedabad, Gujarat), product D.No., and a clear WhatsApp/website call to action.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'instagram',
    name: 'Instagram',
    category: 'Meta Business',
    maxChars: 2200,
    hashtagsCount: 12,
    profileUrl: 'https://www.instagram.com/pronounjeans/',
    urlPlaceholder: 'https://www.instagram.com/pronounjeans/',
    composerUrl: 'https://business.facebook.com/latest/composer',
    seoTip: 'Put the main hook in the first 125 characters before "more". Keep 8–12 targeted wholesale hashtags.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'facebook',
    name: 'Facebook / Meta Business',
    category: 'Meta Business',
    maxChars: 2000,
    hashtagsCount: 6,
    profileUrl: 'https://www.facebook.com/pronounjeans/',
    urlPlaceholder: 'https://www.facebook.com/pronounjeans/',
    composerUrl: 'https://business.facebook.com/latest/composer',
    seoTip: 'Direct product links get rich preview cards on Facebook now that og:image is optimized.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    category: 'B2B Network',
    maxChars: 3000,
    hashtagsCount: 5,
    profileUrl: '',
    urlPlaceholder: 'https://www.linkedin.com/company/...',
    composerUrl: 'https://www.linkedin.com/feed/?shareActive=true',
    seoTip: 'Lead with B2B margin/retailer value, fabric specs, size sets, and pan-India dispatch.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    category: 'Visual Search',
    maxChars: 500,
    hashtagsCount: 6,
    profileUrl: '',
    urlPlaceholder: 'https://in.pinterest.com/...',
    composerUrl: 'https://www.pinterest.com/pin-creation-tool/',
    seoTip: 'Keyword-rich title + concise fabric/fit description works like Google Images SEO.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'x',
    name: 'X (Twitter)',
    category: 'Real-time',
    maxChars: 280,
    hashtagsCount: 3,
    profileUrl: '',
    urlPlaceholder: 'https://x.com/...',
    composerUrl: 'https://twitter.com/intent/tweet',
    seoTip: 'Keep it punchy under 280 characters with 2–3 hashtags and the clean product URL.',
    enabled: true,
    builtIn: true,
  },
  {
    id: 'youtube',
    name: 'YouTube Shorts / Community',
    category: 'Video SEO',
    maxChars: 1000,
    hashtagsCount: 5,
    profileUrl: '',
    urlPlaceholder: 'https://www.youtube.com/@...',
    composerUrl: 'https://studio.youtube.com/',
    seoTip: 'Name the D.No., fabric, and "wholesale manufacturer Ahmedabad" in the first two lines.',
    enabled: false,
    builtIn: true,
  },
  {
    id: 'whatsapp_channel',
    name: 'WhatsApp Channel / Status',
    category: 'Direct B2B',
    maxChars: 1024,
    hashtagsCount: 0,
    profileUrl: 'https://wa.me/919375143100',
    urlPlaceholder: 'https://whatsapp.com/channel/...',
    composerUrl: 'https://web.whatsapp.com/',
    seoTip: 'Skip hashtags on WhatsApp. Use bold *asterisks*, crisp bullets, MOQ, and the direct link.',
    enabled: true,
    builtIn: true,
  },
];

export function sanitizeHttpUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const u = new URL(value);
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.toString();
    return '';
  } catch {
    return '';
  }
}

export function slugifyChannelId(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32) || `channel_${Date.now()}`;
}

export function loadSocialChannels() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_SOCIAL_CHANNELS;
  }
  try {
    const raw = window.localStorage.getItem(SOCIAL_STORAGE_KEY);
    if (!raw) return DEFAULT_SOCIAL_CHANNELS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_SOCIAL_CHANNELS;

    const byId = new Map(parsed.map((c) => [c.id, c]));
    const mergedBuiltIns = DEFAULT_SOCIAL_CHANNELS.map((def) => {
      const saved = byId.get(def.id);
      if (!saved) return def;
      return {
        ...def,
        profileUrl: typeof saved.profileUrl === 'string' ? sanitizeHttpUrl(saved.profileUrl) : def.profileUrl,
        composerUrl: typeof saved.composerUrl === 'string' && saved.composerUrl
          ? sanitizeHttpUrl(saved.composerUrl) || def.composerUrl
          : def.composerUrl,
        enabled: typeof saved.enabled === 'boolean' ? saved.enabled : def.enabled,
      };
    });

    const builtInIds = new Set(DEFAULT_SOCIAL_CHANNELS.map((c) => c.id));
    const custom = parsed
      .filter((c) => c && c.id && !builtInIds.has(c.id) && c.name)
      .map((c) => ({
        id: String(c.id),
        name: String(c.name).trim(),
        category: String(c.category || 'Custom').trim(),
        maxChars: Math.max(100, Math.min(5000, Number(c.maxChars) || 1000)),
        hashtagsCount: Math.max(0, Math.min(20, Number(c.hashtagsCount) || 5)),
        profileUrl: sanitizeHttpUrl(c.profileUrl),
        urlPlaceholder: 'https://...',
        composerUrl: sanitizeHttpUrl(c.composerUrl) || sanitizeHttpUrl(c.profileUrl) || '',
        seoTip: String(c.seoTip || 'Keep the hook clear and include the product link + WhatsApp CTA.').trim(),
        enabled: typeof c.enabled === 'boolean' ? c.enabled : true,
        builtIn: false,
      }));

    return [...mergedBuiltIns, ...custom];
  } catch {
    return DEFAULT_SOCIAL_CHANNELS;
  }
}

export function saveSocialChannels(channels) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(channels));
  } catch {
    // Ignore storage quota errors
  }
}

export function resetSocialChannels() {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.removeItem(SOCIAL_STORAGE_KEY);
  }
  return DEFAULT_SOCIAL_CHANNELS;
}

export function createCustomChannel({ name, category, profileUrl, composerUrl, maxChars, hashtagsCount, seoTip }) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Channel name is required.');
  return {
    id: `${slugifyChannelId(cleanName)}_${Date.now().toString(36).slice(-4)}`,
    name: cleanName,
    category: String(category || 'Custom').trim(),
    maxChars: Math.max(100, Math.min(5000, Number(maxChars) || 1000)),
    hashtagsCount: Math.max(0, Math.min(20, Number(hashtagsCount ?? 5))),
    profileUrl: sanitizeHttpUrl(profileUrl),
    urlPlaceholder: 'https://...',
    composerUrl: sanitizeHttpUrl(composerUrl) || sanitizeHttpUrl(profileUrl) || '',
    seoTip: String(seoTip || 'Lead with the design number, fabric benefit, MOQ, and clean product link.').trim(),
    enabled: true,
    builtIn: false,
  };
}
