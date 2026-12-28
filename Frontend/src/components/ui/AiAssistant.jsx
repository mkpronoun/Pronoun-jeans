import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Sparkles, X, Send, ArrowRight, Loader, MapPin, Phone, MessageCircle,
} from 'lucide-react';
import api from '../../api/axios';
import {
  BRAND, BUSINESS, formatPhone, moqLabel, plainText, productEnquiry,
  telHref, waHref, WHATSAPP_ENQUIRY,
} from '../../content/seoContent';
import { EXCHANGE_POLICY } from '../../content/legalContent';
import { absoluteUrl } from '../../config/site';
import {
  trackAiChatOpen, trackAiChatQuery, trackWhatsAppClick,
} from '../../utils/analytics';

const QUICK_PROMPTS = [
  { label: 'New Arrivals', query: 'Show latest new arrivals' },
  { label: 'Cargo Pants', query: 'cargo pants' },
  { label: 'MOQ & Pricing', query: 'What is MOQ and wholesale price?' },
  { label: 'Shipping & COD', query: 'Shipping charges and COD details' },
  { label: 'Return Policy', query: 'Return exchange policy' },
  { label: 'Contact & Map', query: 'Address phone hours map' },
];

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'a', 'an', 'for', 'to', 'of', 'in', 'on', 'and', 'or',
  'me', 'my', 'show', 'give', 'want', 'need', 'have', 'do', 'you', 'your',
  'please', 'plz', 'hai', 'hain', 'ka', 'ki', 'ke', 'ko', 'se', 'aur', 'kya',
  'batao', 'dikhao', 'chahiye', 'mil', 'milega', 'karo', 'with', 'about',
  'what', 'how', 'where', 'can', 'i', 'we',
]);

function normalize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim();
}

function productSearchText(product) {
  const colors = [...new Set((product.variations || []).map((v) => v.color_name || v.color || '').filter(Boolean))].join(' ');
  const sizes = [...new Set((product.variations || []).map((v) => v.size || '').filter(Boolean))].join(' ');
  return normalize([
    product.name,
    product.category_name,
    plainText(product.fabric_details),
    plainText(product.description).slice(0, 400),
    colors,
    sizes,
  ].join(' '));
}

function sortNewest(products) {
  return [...products].sort((a, b) => {
    const da = Date.parse(a.created_at || '') || 0;
    const db = Date.parse(b.created_at || '') || 0;
    if (db !== da) return db - da;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
}

function searchProducts(query, products, limit = 3) {
  const qNorm = normalize(query);
  const tokens = qNorm.split(' ').filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  if (!tokens.length) return [];

  const scored = [];
  for (const p of products) {
    if (!p || p.is_active === false) continue;
    const haystack = productSearchText(p);
    const titleNorm = normalize(p.name);
    const catNorm = normalize(p.category_name);
    let score = 0;

    if (qNorm.length >= 3 && titleNorm.includes(qNorm)) score += 10;
    for (const token of tokens) {
      if (/^\d{3,5}$/.test(token) && titleNorm.includes(token)) score += 12;
      if (catNorm.includes(token)) score += 5;
      if (titleNorm.includes(token)) score += 4;
      else if (haystack.includes(token)) score += 2;
      // Basic singular/plural match (e.g. cargo <-> cargos, shorts <-> short)
      const stem = token.endsWith('s') && token.length > 3 ? token.slice(0, -1) : `${token}s`;
      if (stem !== token && (titleNorm.includes(stem) || catNorm.includes(stem))) score += 2;
    }

    if (score > 0) scored.push({ product: p, score });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((entry) => entry.product);
}

function hasAny(text, words) {
  return words.some((w) => text.includes(w));
}

function isHinglish(query) {
  return hasAny(normalize(query), [
    'kya', 'hai', 'hain', 'kaise', 'kese', 'kaha', 'kahan', 'milega', 'chahiye',
    'batao', 'dikhao', 'naya', 'naye', 'rate', 'kimat', 'bhav', 'kitna', 'kitne',
    'kab', 'bhejte', 'dukan', 'wapsi', 'badalna',
  ]);
}

function buildReply(query, products, categories) {
  const q = normalize(query);
  const hi = isHinglish(query);

  if (!q) {
    return {
      text: hi
        ? 'Koi bhi design number, category (cargo, trousers, shorts, boxers) ya wholesale policy puchiye!'
        : 'Ask me about any design number, category (cargo, trousers, shorts, boxers), MOQ, shipping, or contact details.',
    };
  }

  // 1. Direct design/product/category matches take priority when specific
  const matches = searchProducts(query, products, 3);
  const asksNew = hasAny(q, ['new', 'latest', 'arrival', 'fresh', 'naya', 'naye', 'recent', 'trending']);
  const asksMoqPrice = hasAny(q, [
    'moq', 'price', 'rate', 'cost', 'wholesale', 'b2b', 'login', 'register',
    'account', 'partner', 'kimat', 'bhav', 'minimum', 'retail', 'single', 'bulk', 'margin',
  ]);
  const asksShipping = hasAny(q, [
    'shipping', 'delivery', 'cod', 'cash on delivery', 'dispatch', 'courier',
    'transport', 'charge', 'free shipping', 'bhejte', 'pahuch', 'days',
  ]);
  const asksExchange = hasAny(q, [
    'return', 'exchange', 'refund', 'cancel', 'damage', 'damaged', 'wrong',
    'defect', 'video', 'unboxing', 'wapsi', 'badalna', 'policy',
  ]);
  const asksContact = hasAny(q, [
    'contact', 'address', 'location', 'map', 'phone', 'number', 'call',
    'whatsapp', 'email', 'hour', 'time', 'timing', 'open', 'sunday', 'closed',
    'ahmedabad', 'khokhra', 'kaha', 'kahan', 'dukan', 'visit',
  ]);
  const asksOffers = hasAny(q, ['offer', 'discount', 'sale', 'deal', 'coupon', 'scheme']);
  const asksCategories = hasAny(q, ['category', 'categories', 'collection', 'range', 'catalog', 'catalogue', 'variety', 'kya milta']);

  if (asksNew) {
    const newest = sortNewest(products.filter((p) => p && p.is_active !== false)).slice(0, 3);
    if (newest.length > 0) {
      return {
        text: hi
          ? `Ye hamare latest ${newest.length} new arrivals hain (automatic catalog se):`
          : `Here are our ${newest.length} newest wholesale arrivals:`,
        products: newest,
        links: [{ to: '/catalog', label: 'Browse Full Catalog' }],
      };
    }
    return {
      text: hi
        ? 'Latest products catalog me live hain — neeche click karke dekh sakte hain.'
        : 'Our latest products are live in the full wholesale catalogue:',
      links: [{ to: '/catalog', label: 'Browse Full Catalog' }],
    };
  }

  if (matches.length > 0 && !asksMoqPrice && !asksShipping && !asksExchange && !asksContact) {
    return {
      text: hi
        ? `"${query}" ke liye ye matching designs mile hain (wholesale rates login ke baad dikhte hain):`
        : `I found ${matches.length} matching wholesale design${matches.length > 1 ? 's' : ''} for "${query}":`,
      products: matches,
      links: [{ to: '/catalog', label: 'See All Designs' }],
    };
  }

  if (asksMoqPrice) {
    return {
      text: hi
        ? `Hum sirf B2B wholesale me deal karte hain (single retail piece nahi). Minimum order (MOQ) sirf 1 size set per design aur colour hai (L–2XL, L–3XL, M–3XL ya waist 28–36). Wholesale set rates dekhne ke liye Partner Account me login karein.`
        : `We supply B2B wholesale only (no single-piece retail). MOQ is just 1 ready size set per design & colour (L–2XL, L–3XL, M–3XL, or waist 28–36). Wholesale prices are shown only to verified B2B buyers after sign-in.`,
      links: [
        { to: '/login', label: 'Partner Login / Request Access' },
        { to: '/catalog', label: 'Browse Designs' },
      ],
      waText: WHATSAPP_ENQUIRY,
    };
  }

  if (asksShipping) {
    return {
      text: hi
        ? `Shipping Policy:\n• ₹15,000 se kam order pe ₹300 shipping\n• ₹15,000 ya upar FREE shipping\n• Pan-India dispatch Ahmedabad se (approx. 5–10 business days)\n• COD orders ke liye 10% advance token zaroori ho sakta hai.`
        : `Shipping & Delivery:\n• ₹300 shipping on orders below ₹15,000\n• FREE shipping on orders of ₹15,000 or above\n• Dispatched pan-India from Ahmedabad (usually 5–10 business days)\n• COD orders may require a 10% advance token for confirmation.`,
      links: [{ to: '/shipping-policy', label: 'Full Shipping Policy' }],
    };
  }

  if (asksExchange) {
    return {
      text: hi
        ? `Exchange Policy:\n• Sirf damaged ya wrong goods ke liye ${EXCHANGE_POLICY.windowDays} ${EXCHANGE_POLICY.windowUnit} (${EXCHANGE_POLICY.windowFrom} se) me claim karein\n• Continuous unboxing video compulsory hai\n• Change of mind / unsold stock par refund nahi hota\n• Same design exchange stock ke hisaab se milta hai.`
        : `Exchange & Return Policy:\n• Eligible cases: ${EXCHANGE_POLICY.eligibleCases.join(' & ')} reported within ${EXCHANGE_POLICY.windowDays} ${EXCHANGE_POLICY.windowUnit} from ${EXCHANGE_POLICY.windowFrom}\n• ${EXCHANGE_POLICY.evidence} is compulsory\n• Remedy: ${EXCHANGE_POLICY.remedy}\n• ${EXCHANGE_POLICY.refundStance}`,
      links: [{ to: '/refund-policy', label: 'Full Refund & Exchange Policy' }],
    };
  }

  if (asksContact) {
    return {
      text: `${BUSINESS.displayName}\n${BUSINESS.addressLines.join('\n')}\nHours: ${BUSINESS.hoursLabel} (${BUSINESS.closedLabel})\nPhone/WhatsApp: ${formatPhone(BUSINESS.phone)}\nEmail: ${BUSINESS.email}`,
      showContactActions: true,
      links: [{ to: '/contact', label: 'Open Contact Page' }],
    };
  }

  if (asksOffers) {
    return {
      text: hi
        ? 'Current wholesale offers aur bundle deals yahan check karein:'
        : 'You can view all active wholesale offers and deals here:',
      links: [{ to: '/offers', label: 'View Wholesale Offers' }],
    };
  }

  if (asksCategories) {
    const names = categories.map((c) => c.name).filter(Boolean);
    return {
      text: names.length
        ? (hi ? `Hamari main categories: ${names.join(', ')}.` : `Our live wholesale categories: ${names.join(', ')}.`)
        : 'We manufacture cargo pants, travel-wear pants, cotton trousers, formal pants, shorts, boxers, and co-ord sets.',
      links: categories.slice(0, 4).map((c) => ({ to: `/catalog/${c.slug}`, label: c.name })),
    };
  }

  if (matches.length > 0) {
    return {
      text: hi ? 'Ye matching designs mile hain:' : 'Here are the closest matching designs:',
      products: matches,
    };
  }

  return {
    text: hi
      ? `Is sawal ke liye hamari wholesale team WhatsApp par turant help kar degi. Aap design number ya category (cargo, trousers, shorts, boxers) bhi type kar sakte hain.`
      : `Our Ahmedabad wholesale team can answer that directly on WhatsApp. You can also search by design number or category (cargo, trousers, formal pants, shorts, boxers, co-ord set).`,
    waText: `Hello ${BRAND}! I have a question from the website assistant: "${query}"`,
    links: [{ to: '/catalog', label: 'Browse Catalog' }],
  };
}

export default function AiAssistant() {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'bot',
      text: 'Namaste! I am the PRO-NOUN® Wholesale Assistant. Ask me in English or Hinglish about designs, MOQ, shipping, exchange policy, or WhatsApp enquiry.',
    },
  ]);

  const endRef = useRef(null);
  const inputRef = useRef(null);

  // Lazy-load live catalog only when a visitor opens the assistant
  useEffect(() => {
    if (!open || catalogLoaded || loadingCatalog) return;
    setLoadingCatalog(true);
    Promise.all([
      api.get('products/catalog/?page_size=50').catch(() => ({ data: [] })),
      api.get('products/categories/').catch(() => ({ data: [] })),
    ])
      .then(([pRes, cRes]) => {
        const pList = Array.isArray(pRes.data) ? pRes.data : (pRes.data?.results || []);
        const cList = Array.isArray(cRes.data) ? cRes.data : (cRes.data?.results || []);
        setProducts(pList);
        setCategories(cList);
      })
      .finally(() => {
        setCatalogLoaded(true);
        setLoadingCatalog(false);
      });
  }, [open, catalogLoaded, loadingCatalog]);

  useEffect(() => {
    if (!open) return;
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open]);

  const promptChips = useMemo(() => {
    if (categories.length === 0) return QUICK_PROMPTS;
    return QUICK_PROMPTS;
  }, [categories]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) trackAiChatOpen();
  };

  const sendMessage = (raw) => {
    const query = String(raw || '').trim();
    if (!query) return;

    trackAiChatQuery(query);
    const userMsg = { id: `u-${Date.now()}`, role: 'user', text: query };
    const reply = buildReply(query, products, categories);
    const botMsg = { id: `b-${Date.now() + 1}`, role: 'bot', ...reply };

    setMessages((prev) => [...prev, userMsg, botMsg]);
    setInput('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    sendMessage(input);
  };

  return (
    <>
      {/* Floating launcher sits above WhatsAppCTA (bottom-6 right-6) */}
      <button
        type="button"
        onClick={handleToggle}
        aria-label={open ? 'Close wholesale assistant' : 'Open AI wholesale assistant'}
        title="PRO-NOUN® Wholesale Assistant"
        className="fixed bottom-24 right-6 z-[60] flex items-center justify-center w-14 h-14 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border border-white/15 dark:border-zinc-300 shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-200"
      >
        {open ? <X className="w-6 h-6" /> : <Sparkles className="w-6 h-6 text-accent" />}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="PRO-NOUN Wholesale Assistant"
          className="fixed bottom-40 right-4 sm:right-6 z-[70] w-[calc(100vw-2rem)] sm:w-96 max-h-[70vh] flex flex-col rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 bg-zinc-900 text-white border-b border-white/10">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-accent/20 border border-accent/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-accent" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black tracking-tight truncate">PRO-NOUN® Assistant</p>
                <p className="text-[11px] text-white/65 truncate">
                  {loadingCatalog ? 'Syncing live catalogue…' : 'Wholesale helper • English / Hinglish'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-gray-50 dark:bg-zinc-950/60">
            {messages.map((msg) => (
              <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === 'user'
                      ? 'bg-accent text-white rounded-br-sm'
                      : 'bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-200 border border-gray-200 dark:border-white/10 rounded-bl-sm'
                  }`}
                >
                  {msg.text}
                </div>

                {/* Product cards (no wholesale prices leaked) */}
                {Array.isArray(msg.products) && msg.products.length > 0 && (
                  <div className="w-full mt-2 space-y-2">
                    {msg.products.map((p) => {
                      const productUrl = absoluteUrl(`/product/${p.slug}`);
                      const waText = productEnquiry(p, { url: productUrl });
                      return (
                        <div
                          key={p.id}
                          className="flex gap-2.5 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10"
                        >
                          {p.image && (
                            <img
                              src={p.image}
                              alt={p.name}
                              loading="lazy"
                              className="w-14 h-16 rounded-lg object-cover bg-gray-100 dark:bg-zinc-800 shrink-0"
                            />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-accent truncate">
                              {p.category_name || "Men's Bottom-wear"}
                            </p>
                            <p className="text-xs font-bold text-gray-900 dark:text-zinc-100 line-clamp-2 leading-snug">
                              {p.name}
                            </p>
                            <p className="text-[10px] text-gray-500 dark:text-zinc-400 mt-0.5">
                              MOQ: {moqLabel(p)}
                            </p>
                            <div className="flex items-center gap-2 mt-1.5">
                              <Link
                                to={`/product/${p.slug}`}
                                onClick={() => setOpen(false)}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-accent hover:underline"
                              >
                                View <ArrowRight className="w-3 h-3" />
                              </Link>
                              <a
                                href={waHref(BUSINESS.whatsapp, waText)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => trackWhatsAppClick({
                                  source: 'ai_assistant',
                                  productName: p.name,
                                  productId: p.id,
                                })}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                              >
                                <MessageCircle className="w-3 h-3" /> WhatsApp
                              </a>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Contact quick actions */}
                {msg.showContactActions && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    <a
                      href={telHref(BUSINESS.phone)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-[11px] font-bold text-gray-800 dark:text-zinc-200 hover:border-accent"
                    >
                      <Phone className="w-3 h-3 text-accent" /> Call Now
                    </a>
                    <a
                      href={BUSINESS.mapUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-[11px] font-bold text-gray-800 dark:text-zinc-200 hover:border-accent"
                    >
                      <MapPin className="w-3 h-3 text-accent" /> Google Map
                    </a>
                    <a
                      href={waHref(BUSINESS.whatsapp, WHATSAPP_ENQUIRY)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackWhatsAppClick({ source: 'ai_assistant_contact' })}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                    >
                      <MessageCircle className="w-3 h-3" /> WhatsApp
                    </a>
                  </div>
                )}

                {/* Navigation links */}
                {(msg.links?.length > 0 || msg.waText) && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {(msg.links || []).map((l) => (
                      <Link
                        key={l.to + l.label}
                        to={l.to}
                        onClick={() => setOpen(false)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 text-[11px] font-bold text-accent hover:border-accent"
                      >
                        {l.label} <ArrowRight className="w-3 h-3" />
                      </Link>
                    ))}
                    {msg.waText && (
                      <a
                        href={waHref(BUSINESS.whatsapp, msg.waText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackWhatsAppClick({ source: 'ai_assistant_fallback' })}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-bold hover:bg-emerald-700"
                      >
                        <MessageCircle className="w-3 h-3" /> Ask on WhatsApp
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}

            {loadingCatalog && (
              <div className="flex items-center gap-2 text-[11px] text-gray-500 dark:text-zinc-400">
                <Loader className="w-3 h-3 animate-spin text-accent" /> Loading live catalogue…
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick prompts */}
          <div className="px-3 pt-2 pb-1.5 flex gap-1.5 overflow-x-auto bg-white dark:bg-zinc-900 border-t border-gray-100 dark:border-white/5">
            {promptChips.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => sendMessage(chip.query)}
                className="shrink-0 px-2.5 py-1 rounded-full bg-gray-100 dark:bg-zinc-800 hover:bg-accent hover:text-white text-[11px] font-semibold text-gray-700 dark:text-zinc-300 transition-colors"
              >
                {chip.label}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="p-2.5 flex items-center gap-2 bg-white dark:bg-zinc-900 border-t border-gray-100 dark:border-white/5">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask design no., cargo, MOQ, shipping…"
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-gray-100 dark:bg-zinc-800 text-xs sm:text-sm text-gray-900 dark:text-zinc-100 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="w-9 h-9 rounded-xl bg-accent hover:bg-red-700 text-white flex items-center justify-center shrink-0 transition-colors"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
