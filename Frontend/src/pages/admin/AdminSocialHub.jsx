import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Share2, Sparkles, Plus, Copy, Check, ExternalLink, Download, Trash2,
  RotateCcw, Upload, AlertCircle, Globe, ShieldCheck, Loader,
} from 'lucide-react';
import api from '../../api/axios';
import {
  createCustomChannel, loadSocialChannels, resetSocialChannels,
  sanitizeHttpUrl, saveSocialChannels,
} from '../../config/socialChannels';
import { buildBulkCsv, generateSocialPost } from '../../utils/socialContentGenerator';
import { SITE_URL } from '../../config/site';
import { isMetaPixelConfigured, trackSocialPostGenerated } from '../../utils/analytics';

const TONES = [
  { id: 'new_arrival', label: 'New Arrival' },
  { id: 'wholesale', label: 'B2B Wholesale' },
  { id: 'offer', label: 'Offer / Drop' },
  { id: 'seo_guide', label: 'SEO Guide' },
];

const LANGUAGES = [
  { id: 'en', label: 'English' },
  { id: 'hinglish', label: 'Hinglish' },
];

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function AdminSocialHub() {
  const [tab, setTab] = useState('studio');
  const [channels, setChannels] = useState(() => loadSocialChannels());
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [tone, setTone] = useState('new_arrival');
  const [language, setLanguage] = useState('en');
  const [selectedChannelIds, setSelectedChannelIds] = useState(() =>
    loadSocialChannels().filter((c) => c.enabled).map((c) => c.id),
  );
  const [copiedId, setCopiedId] = useState('');
  const [notice, setNotice] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newChannel, setNewChannel] = useState({
    name: '',
    category: 'Social',
    profileUrl: '',
    composerUrl: '',
    maxChars: '1000',
    hashtagsCount: '5',
    seoTip: '',
  });
  const fileInputRef = useRef(null);
  const pixelActive = isMetaPixelConfigured();

  useEffect(() => {
    saveSocialChannels(channels);
  }, [channels]);

  useEffect(() => {
    setLoadingProducts(true);
    api.get('products/catalog/?page_size=50')
      .then((res) => {
        const list = Array.isArray(res.data) ? res.data : (res.data?.results || []);
        const active = list.filter((p) => p && p.is_active !== false);
        setProducts(active);
        if (active.length > 0) setSelectedProductId(String(active[0].id));
      })
      .catch(() => setProducts([]))
      .finally(() => setLoadingProducts(false));
  }, []);

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3000);
  };

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(selectedProductId)) || null,
    [products, selectedProductId],
  );

  const generatedPosts = useMemo(() => {
    if (!selectedProduct) return [];
    return channels
      .filter((c) => selectedChannelIds.includes(c.id))
      .map((channel) => {
        const post = generateSocialPost({
          product: selectedProduct,
          channel,
          tone,
          language,
          siteUrl: SITE_URL,
        });
        return {
          channel,
          ...post,
          channelName: channel.name,
          productCategory: selectedProduct.category_name || "Men's Bottom-wear",
          productName: selectedProduct.name,
          imageUrl: selectedProduct.image || '',
        };
      });
  }, [channels, selectedChannelIds, selectedProduct, tone, language]);

  const toggleChannelEnabled = (id) => {
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)));
  };

  const updateChannelField = (id, field, value) => {
    setChannels((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
  };

  const removeChannel = (id) => {
    setChannels((prev) => prev.filter((c) => c.id !== id));
    setSelectedChannelIds((prev) => prev.filter((cid) => cid !== id));
    flash('Custom channel removed.');
  };

  const handleAddChannel = (e) => {
    e.preventDefault();
    try {
      const created = createCustomChannel(newChannel);
      setChannels((prev) => [...prev, created]);
      setSelectedChannelIds((prev) => [...prev, created.id]);
      setNewChannel({
        name: '', category: 'Social', profileUrl: '', composerUrl: '',
        maxChars: '1000', hashtagsCount: '5', seoTip: '',
      });
      setShowAddForm(false);
      flash(`Added "${created.name}" connector.`);
    } catch (err) {
      flash(err.message || 'Could not add channel.');
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      trackSocialPostGenerated(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      flash('Could not copy automatically — please select and copy manually.');
    }
  };

  const handleDownloadCsv = () => {
    if (!generatedPosts.length) return;
    const csv = buildBulkCsv(generatedPosts);
    const slug = (selectedProduct?.slug || 'pronoun-social').slice(0, 40);
    downloadFile(`${slug}-social-posts.csv`, csv, 'text/csv;charset=utf-8;');
    trackSocialPostGenerated('bulk_csv');
    flash('Bulk CSV downloaded — ready for Meta Business Suite, Metricool, Buffer, or Google Sheets.');
  };

  const handleExportJson = () => {
    downloadFile('pronoun-social-channels.json', JSON.stringify(channels, null, 2), 'application/json');
    flash('Channel config exported.');
  };

  const handleImportJson = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '[]'));
        if (!Array.isArray(parsed) || !parsed.length) throw new Error('Invalid JSON');
        setChannels(parsed);
        flash('Channels imported.');
      } catch {
        flash('Invalid JSON file. Please upload an exported channel config.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetDefaults = () => {
    const defaults = resetSocialChannels();
    setChannels(defaults);
    setSelectedChannelIds(defaults.filter((c) => c.enabled).map((c) => c.id));
    flash('Restored default channels.');
  };

  const toggleStudioChannel = (id) => {
    setSelectedChannelIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const metaFb = channels.find((c) => c.id === 'facebook');
  const metaIg = channels.find((c) => c.id === 'instagram');

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-accent text-xs font-black uppercase tracking-widest mb-1">
            <Share2 className="w-3.5 h-3.5" /> Social & AI SEO Hub
          </div>
          <h1 className="text-2xl font-black text-gray-900 dark:text-zinc-100">
            Social Media Connector & AI Content Studio
          </h1>
          <p className="text-sm text-gray-500 dark:text-zinc-400 mt-1">
            Manage Google Business, Meta (Facebook & Instagram), LinkedIn, Pinterest, X, YouTube & any future channel in one place.
          </p>
        </div>
        {notice && (
          <div className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <Check className="w-3.5 h-3.5" /> {notice}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-200 dark:border-white/10 pb-3">
        {[
          { id: 'studio', label: 'AI SEO Post Studio', icon: Sparkles },
          { id: 'channels', label: `Channels (${channels.filter((c) => c.enabled).length}/${channels.length})`, icon: Share2 },
          { id: 'meta', label: 'Meta Business Setup', icon: Globe },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-colors ${
              tab === id
                ? 'bg-accent text-white shadow-sm'
                : 'bg-white dark:bg-zinc-900 text-gray-600 dark:text-zinc-400 border border-gray-200 dark:border-white/10 hover:text-gray-900 dark:hover:text-zinc-100'
            }`}
          >
            <Icon className="w-4 h-4" /> {label}
          </button>
        ))}
      </div>

      {/* ── TAB 1: AI SEO POST STUDIO ── */}
      {tab === 'studio' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-1">
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 mb-1.5">
                  Select Product
                </label>
                {loadingProducts ? (
                  <div className="flex items-center gap-2 text-xs text-gray-500 py-2.5">
                    <Loader className="w-4 h-4 animate-spin text-accent" /> Loading live catalogue…
                  </div>
                ) : (
                  <select
                    value={selectedProductId}
                    onChange={(e) => setSelectedProductId(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.category_name})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 mb-1.5">
                  Post Tone
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TONES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTone(t.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                        tone === t.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400 mb-1.5">
                  Language
                </label>
                <div className="flex gap-1.5">
                  {LANGUAGES.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setLanguage(l.id)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors ${
                        language === l.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-zinc-300'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100 dark:border-white/5">
              <div className="flex flex-wrap gap-2">
                {channels.map((ch) => {
                  const active = selectedChannelIds.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => toggleStudioChannel(ch.id)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold border transition-colors ${
                        active
                          ? 'bg-accent/10 border-accent text-accent'
                          : 'bg-transparent border-gray-200 dark:border-white/10 text-gray-500 dark:text-zinc-400'
                      }`}
                    >
                      {ch.name}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={!generatedPosts.length}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold hover:opacity-90 disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" /> Export Bulk CSV
              </button>
            </div>
          </div>

          <div className="text-xs text-gray-500 dark:text-zinc-400 flex items-center gap-2 px-1">
            <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
            All generated captions automatically strip wholesale prices and MRP numbers so private B2B rates never leak publicly.
          </div>

          {generatedPosts.length === 0 ? (
            <div className="bg-white dark:bg-zinc-900 border border-dashed border-gray-300 dark:border-white/15 rounded-2xl p-10 text-center text-sm text-gray-500 dark:text-zinc-400">
              Select a product and at least one social channel above to generate SEO-ready posts.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {generatedPosts.map(({ channel, text, length, maxChars }) => (
                <div
                  key={channel.id}
                  className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-2xl p-4 flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-widest text-accent">{channel.category}</p>
                      <h3 className="text-sm font-black text-gray-900 dark:text-zinc-100">{channel.name}</h3>
                    </div>
                    <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                      length > maxChars * 0.95
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-400'
                    }`}>
                      {length}/{maxChars}
                    </span>
                  </div>

                  <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-gray-800 dark:text-zinc-200 bg-gray-50 dark:bg-zinc-950/60 border border-gray-100 dark:border-white/5 rounded-xl p-3 flex-1 max-h-60 overflow-y-auto">
                    {text}
                  </pre>

                  <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                    <strong>SEO Tip:</strong> {channel.seoTip}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCopy(channel.id, text)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-red-700 text-white text-xs font-bold transition-colors"
                    >
                      {copiedId === channel.id ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedId === channel.id ? 'Copied!' : 'Copy Caption'}
                    </button>
                    {channel.composerUrl && (
                      <a
                        href={channel.composerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-800 dark:text-zinc-200 text-xs font-bold transition-colors"
                      >
                        Open {channel.name.split('/')[0].trim()} <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: CHANNELS & CUSTOM CONNECTOR ── */}
      {tab === 'channels' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 text-xs text-amber-800 dark:text-amber-200">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Channel settings & custom connectors are saved in this browser (<code>localStorage</code>). Use <strong>Export JSON</strong> to back them up or move them to another device. Cross-device syncing & auto-posting require connecting official OAuth tokens on the backend.
            </span>
          </div>

          <div className="flex flex-wrap gap-2 justify-between items-center">
            <button
              type="button"
              onClick={() => setShowAddForm((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent hover:bg-red-700 text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Add Social Channel
            </button>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-zinc-300">
                <Download className="w-3.5 h-3.5" /> Export JSON
              </button>
              <button type="button" onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-700 dark:text-zinc-300">
                <Upload className="w-3.5 h-3.5" /> Import JSON
              </button>
              <input ref={fileInputRef} type="file" accept="application/json" onChange={handleImportJson} className="hidden" />
              <button type="button" onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-white/10 text-xs font-bold text-gray-500 hover:text-red-600">
                <RotateCcw className="w-3.5 h-3.5" /> Reset
              </button>
            </div>
          </div>

          {showAddForm && (
            <form onSubmit={handleAddChannel} className="bg-white dark:bg-zinc-900 border border-accent/30 rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input required placeholder="Channel Name (e.g. Threads, Telegram, ShareChat)"
                value={newChannel.name} onChange={(e) => setNewChannel((s) => ({ ...s, name: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input placeholder="Category (e.g. Community, Video, B2B)"
                value={newChannel.category} onChange={(e) => setNewChannel((s) => ({ ...s, category: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input placeholder="Profile URL (https://...)"
                value={newChannel.profileUrl} onChange={(e) => setNewChannel((s) => ({ ...s, profileUrl: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input placeholder="Composer / Post URL (optional)"
                value={newChannel.composerUrl} onChange={(e) => setNewChannel((s) => ({ ...s, composerUrl: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input type="number" min="100" max="5000" placeholder="Max characters (default 1000)"
                value={newChannel.maxChars} onChange={(e) => setNewChannel((s) => ({ ...s, maxChars: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input type="number" min="0" max="20" placeholder="Hashtags count (default 5)"
                value={newChannel.hashtagsCount} onChange={(e) => setNewChannel((s) => ({ ...s, hashtagsCount: e.target.value }))}
                className="px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <input placeholder="SEO tip for this channel (optional)"
                value={newChannel.seoTip} onChange={(e) => setNewChannel((s) => ({ ...s, seoTip: e.target.value }))}
                className="sm:col-span-2 px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-sm text-gray-900 dark:text-zinc-100" />
              <div className="sm:col-span-2 flex gap-2">
                <button type="submit" className="px-4 py-2 rounded-xl bg-accent text-white text-xs font-bold">
                  Save Channel
                </button>
                <button type="button" onClick={() => setShowAddForm(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-zinc-800 text-gray-600 dark:text-zinc-300 text-xs font-bold">
                  Cancel
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {channels.map((ch) => (
              <div key={ch.id} className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-black uppercase tracking-widest text-accent">{ch.category}</p>
                    <h3 className="text-sm font-black text-gray-900 dark:text-zinc-100">{ch.name}</h3>
                    <p className="text-[11px] text-gray-500 dark:text-zinc-400">
                      Limit: {ch.maxChars} chars • {ch.hashtagsCount} hashtags
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleChannelEnabled(ch.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        ch.enabled
                          ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                          : 'bg-gray-100 dark:bg-zinc-800 text-gray-500'
                      }`}
                    >
                      {ch.enabled ? 'Active' : 'Off'}
                    </button>
                    {!ch.builtIn && (
                      <button type="button" onClick={() => removeChannel(ch.id)} aria-label={`Delete ${ch.name}`}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                    Profile URL
                  </label>
                  <input
                    type="url"
                    value={ch.profileUrl}
                    placeholder={ch.urlPlaceholder}
                    onChange={(e) => updateChannelField(ch.id, 'profileUrl', e.target.value)}
                    onBlur={(e) => updateChannelField(ch.id, 'profileUrl', sanitizeHttpUrl(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 text-xs text-gray-900 dark:text-zinc-100"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {ch.profileUrl && (
                    <a href={ch.profileUrl} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-accent hover:underline">
                      Visit Profile <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {ch.composerUrl && (
                    <a href={ch.composerUrl} target="_blank" rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-gray-600 dark:text-zinc-300 hover:underline ml-auto">
                      Open Composer <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── TAB 3: META BUSINESS SETUP ── */}
      {tab === 'meta' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-accent">Meta Business Suite</p>
                <h2 className="text-lg font-black text-gray-900 dark:text-zinc-100">
                  Facebook & Instagram Integration Status
                </h2>
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${
                pixelActive
                  ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                  : 'bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300'
              }`}>
                {pixelActive ? 'Meta Pixel LIVE' : 'Meta Pixel Ready (Needs ID)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <a href={metaFb?.profileUrl || 'https://www.facebook.com/pronounjeans/'} target="_blank" rel="noopener noreferrer"
                className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 hover:border-accent transition-colors">
                <p className="text-[10px] font-bold uppercase text-gray-500">Facebook Page</p>
                <p className="text-sm font-bold text-gray-900 dark:text-zinc-100 mt-0.5 flex items-center gap-1">
                  pronounjeans <ExternalLink className="w-3 h-3 text-accent" />
                </p>
              </a>
              <a href={metaIg?.profileUrl || 'https://www.instagram.com/pronounjeans/'} target="_blank" rel="noopener noreferrer"
                className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 hover:border-accent transition-colors">
                <p className="text-[10px] font-bold uppercase text-gray-500">Instagram Business</p>
                <p className="text-sm font-bold text-gray-900 dark:text-zinc-100 mt-0.5 flex items-center gap-1">
                  @pronounjeans <ExternalLink className="w-3 h-3 text-accent" />
                </p>
              </a>
              <a href="https://business.facebook.com/" target="_blank" rel="noopener noreferrer"
                className="p-3.5 rounded-xl bg-gray-50 dark:bg-zinc-800 border border-gray-200 dark:border-white/10 hover:border-accent transition-colors">
                <p className="text-[10px] font-bold uppercase text-gray-500">Meta Business Suite</p>
                <p className="text-sm font-bold text-gray-900 dark:text-zinc-100 mt-0.5 flex items-center gap-1">
                  Open Dashboard <ExternalLink className="w-3 h-3 text-accent" />
                </p>
              </a>
            </div>

            <div className="space-y-2.5 text-sm text-gray-700 dark:text-zinc-300 border-t border-gray-100 dark:border-white/5 pt-4">
              <h3 className="font-black text-gray-900 dark:text-zinc-100">Quick Setup Checklist (Free)</h3>
              <ol className="list-decimal list-inside space-y-2 text-xs sm:text-sm leading-relaxed">
                <li>
                  <strong>Connect Facebook + Instagram in Meta Business Suite:</strong> Link <code>facebook.com/pronounjeans</code> and <code>@pronounjeans</code> under Settings → Business Assets.
                </li>
                <li>
                  <strong>Create a Meta Pixel / Dataset (Events Manager):</strong> Copy your numeric Pixel ID (e.g. 15–16 digits).
                </li>
                <li>
                  <strong>Turn on tracking in Vercel (zero code change needed!):</strong> Add environment variable <code>VITE_META_PIXEL_ID</code> = your Pixel ID in Vercel → Project Settings → Environment Variables → Redeploy. The site already forwards <code>ViewContent</code>, <code>AddToCart</code>, <code>Lead</code> (WhatsApp & contact), and <code>Purchase</code> events automatically.
                </li>
                <li>
                  <strong>Verify domain <code>www.pronounjeans.com</code>:</strong> In Meta Business Settings → Brand Safety → Domains, add the DNS TXT record (or send the verification meta tag to your developer).
                </li>
                <li>
                  <strong>WhatsApp Business + Rich Previews:</strong> Your product links already send clean baseline <code>og:image</code> JPEGs so Facebook, Instagram DMs, and WhatsApp show the real product photo.
                </li>
              </ol>
            </div>

            <div className="p-3.5 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-xs text-blue-800 dark:text-blue-200">
              <strong>Important B2B note for Facebook / Instagram Shops:</strong> Meta Commerce Catalogs require a public price per item. Because Pronoun Jeans hides wholesale rates behind B2B login, auto-synced Shops will reject price-less items. The safest workflow is posting/advertising product links directly (with Meta Pixel + WhatsApp enquiry CTAs), or creating a separate manual retail-MRP showcase catalog inside Meta Commerce Manager if you ever want shoppable tags.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
