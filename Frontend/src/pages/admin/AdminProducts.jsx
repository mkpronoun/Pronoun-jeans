import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, Search, Loader, Package, ChevronLeft, ChevronRight, ImageOff, Pencil,
  ArrowUpDown, FolderTree, ToggleLeft, X, AlertCircle, ShoppingBag, Info,
  RefreshCw, CheckCircle2,
} from 'lucide-react';
import { listCategories, listProducts, syncProductToMerchant, updateProduct } from '../../api/adminApi';
import StatusToggle from '../../components/admin/StatusToggle';

/**
 * Whether this product reached Google Merchant Center.
 *
 * Nothing is drawn for a product that was never flagged, which is most of
 * the catalogue — a row of grey "off" pills would be noise on every line.
 */
/**
 * How far this product is from being listable, for products not yet on Google.
 *
 * The toggle itself lives in the editor, so this is the only place the client
 * sees at a glance which rows still need work before they are worth opening.
 */
// A button, not a label: it opens the editor with ?fix=next, which lands on
// the first thing missing with the cursor already in that field. The chip is
// where the admin notices the problem, so it is also where the shortest route
// to fixing it belongs.
function ReadinessBadge({ readiness, status, onFix }) {
  // Once it is listed the Merchant badge says what matters; this would be noise.
  if (!readiness || (status && status.state !== 'off')) return null;
  if (readiness.ready && !readiness.warnings) return null;

  const blocked = !readiness.ready;
  const n = blocked ? readiness.blockers : readiness.warnings;
  const title = blocked
    ? `${n} thing${n === 1 ? '' : 's'} missing before Google will accept this product — click to fix the first one`
    : `Ready to list — ${n} detail${n === 1 ? '' : 's'} would improve the listing. Click to fix the first one`;

  return (
    <button type="button" onClick={onFix} title={title}
      className={`inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-full border text-xs font-bold transition hover:brightness-95 dark:hover:brightness-125 ${
        blocked
          ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20'
          : 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20'
      }`}>
      <Info size={12} />
      <span className="hidden sm:inline">{blocked ? `${n} missing` : `${n} to improve`}</span>
      <span className="sm:hidden">{n}</span>
    </button>
  );
}

function MerchantBadge({ status }) {
  if (!status || status.state === 'off') return null;

  const { state, detail } = status;
  const live = state === 'live';
  const failed = state === 'error';
  const title = failed
    ? `Not on Google: ${detail}`
    : live ? 'Live on Google Merchant' : 'Being sent to Google';

  return (
    <span title={title}
      className={`inline-flex items-center gap-1 shrink-0 px-2 py-1 rounded-full border text-xs font-bold ${
        failed
          ? 'bg-red-50 dark:bg-red-500/10 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20'
          : live
            ? 'bg-green-50 dark:bg-green-500/10 text-green-700 dark:text-green-400 border-green-200 dark:border-green-500/20'
            : 'bg-blue-50 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20'
      }`}>
      {failed ? <AlertCircle size={12} /> : <ShoppingBag size={12} />}
      <span className="hidden sm:inline">{failed ? 'Google' : live ? 'Google' : 'Sending'}</span>
    </span>
  );
}

// Every sort the list offers, as the `ordering` value the API expects. Kept as
// one list so the dropdown and the request cannot disagree about what "Newest"
// means — the API orders by -created_at, and a label that drifts from that is
// a bug nobody notices.
const SORTS = [
  { value: '-created_at',      label: 'Newest first' },
  { value: 'created_at',       label: 'Oldest first' },
  { value: 'name',             label: 'Name A–Z' },
  { value: '-name',            label: 'Name Z–A' },
  { value: '-variation_count', label: 'Most variations' },
  { value: 'variation_count',  label: 'Fewest variations' },
];

const selectCls = 'appearance-none pl-9 pr-8 py-2.5 rounded-xl border border-gray-200 '
  + 'dark:border-white/10 bg-white dark:bg-zinc-900 text-base sm:text-sm font-semibold '
  + 'text-gray-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-accent/40';

/** A select with a leading icon, matching the search field's height. */
const FilterSelect = ({ icon: Icon, value, onChange, children, label }) => (
  <div className="relative">
    <Icon size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}
      className={selectCls}>
      {children}
    </select>
  </div>
);

export default function AdminProducts() {
  const [data, setData]     = useState({ results: [], count: 0 });
  const [loading, setLoad]  = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');   // '' = every category
  const [status, setStatus]     = useState('');   // '' = active and inactive
  const [sort, setSort]         = useState(SORTS[0].value);
  const [categories, setCategories] = useState([]);
  const [page, setPage]     = useState(1);
  const [busyId, setBusy]   = useState(null);
  const [error, setError]   = useState('');
  const [syncingAll, setSyncingAll] = useState(false);
  const [syncSummary, setSyncSummary] = useState(null);
  const syncCancelRef = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    listCategories().then(setCategories).catch(() => setCategories([]));
  }, []);

  const fetch = useCallback(() => {
    setLoad(true);
    // Empty values are dropped rather than sent blank: the API treats an
    // unrecognised is_active as "no filter", but a blank category would be
    // parsed as an id and match nothing.
    listProducts({
      search, page, ordering: sort,
      ...(category ? { category } : {}),
      ...(status ? { is_active: status } : {}),
    })
      .then(setData)
      .catch(() => setData({ results: [], count: 0 }))
      .finally(() => setLoad(false));
  }, [search, page, sort, category, status]);

  useEffect(() => {
    const t = setTimeout(fetch, 200);
    return () => clearTimeout(t);
  }, [fetch]);

  const setActive = (id, value) =>
    setData(d => ({ ...d, results: d.results.map(r => (r.id === id ? { ...r, is_active: value } : r)) }));

  // Optimistic: flip the pill immediately, roll it back if the PATCH fails.
  const toggleActive = async (p) => {
    const next = !p.is_active;
    setBusy(p.id);
    setError('');
    setActive(p.id, next);
    try {
      await updateProduct(p.id, { is_active: next });
    } catch {
      setActive(p.id, p.is_active);
      setError(`Could not ${next ? 'activate' : 'deactivate'} “${p.name}”. Please try again.`);
    } finally {
      setBusy(null);
    }
  };

  // Sequential replacement for `python manage.py merchant_sync` (Render Free
  // plans have no Shell or One-Off Jobs). Only refreshes active products where
  // list_on_merchant is already ON, so it never accidentally withdraws items.
  const handleRefreshAllGoogle = async () => {
    if (syncingAll) return;
    syncCancelRef.current = false;
    setSyncingAll(true);
    setError('');
    setSyncSummary({ phase: 'loading', done: 0, total: 0, ok: 0, failed: 0, skipped: 0, errors: [] });

    try {
      const all = [];
      let pageNum = 1;
      // Cap at 50 pages as a safety guard against unexpected pagination loops
      while (pageNum <= 50) {
        if (syncCancelRef.current) {
          setSyncSummary({
            phase: 'done', done: 0, total: 0, ok: 0, failed: 0, skipped: 0, errors: [],
            message: 'Refresh cancelled.',
          });
          return;
        }
        const res = await listProducts({ page: pageNum, is_active: 'true', ordering: '-created_at' });
        const batch = res?.results || [];
        all.push(...batch);
        if (!res?.next || batch.length === 0) break;
        pageNum += 1;
      }

      const targets = all.filter(p => p.list_on_merchant);
      const skipped = all.length - targets.length;

      if (targets.length === 0) {
        setSyncSummary({
          phase: 'done',
          done: 0,
          total: 0,
          ok: 0,
          failed: 0,
          skipped,
          errors: [],
          message: 'No active products have “List on Google Merchant” turned ON yet.',
        });
        return;
      }

      let ok = 0;
      let failed = 0;
      const errors = [];
      let abortedEarly = false;

      setSyncSummary({ phase: 'running', done: 0, total: targets.length, ok: 0, failed: 0, skipped, errors: [] });

      for (let i = 0; i < targets.length; i += 1) {
        if (syncCancelRef.current) break;
        const p = targets[i];
        try {
          const out = await syncProductToMerchant(p.id);
          ok += 1;
          if (out?.merchant_status) {
            setData(d => ({
              ...d,
              results: d.results.map(r => (r.id === p.id ? { ...r, merchant_status: out.merchant_status } : r)),
            }));
          }
        } catch (err) {
          failed += 1;
          const httpStatus = err?.response?.status;
          const detail = err?.response?.data?.detail || err?.message || 'Sync failed.';
          const ms = err?.response?.data?.merchant_status;
          if (ms) {
            setData(d => ({
              ...d,
              results: d.results.map(r => (r.id === p.id ? { ...r, merchant_status: ms } : r)),
            }));
          }
          if (errors.length < 5) errors.push({ name: p.name, detail });

          // Stop early on server-wide configuration / Merchant Center auth errors
          // instead of firing the exact same failing request for every product.
          if (httpStatus === 503 || /HTTP 401|not a user on Merchant Center|not registered with the merchant account|developer registration|not configured/i.test(detail)) {
            abortedEarly = true;
            setSyncSummary({
              phase: 'done',
              done: i + 1,
              total: targets.length,
              ok,
              failed,
              skipped,
              errors,
              message: 'Stopped early because Google Merchant Center rejected access or needs setup.',
            });
            break;
          }
        }

        setSyncSummary({
          phase: 'running',
          done: i + 1,
          total: targets.length,
          ok,
          failed,
          skipped,
          errors,
        });
      }

      if (!abortedEarly) {
        setSyncSummary({
          phase: 'done',
          done: ok + failed,
          total: targets.length,
          ok,
          failed,
          skipped,
          errors,
          message: syncCancelRef.current ? 'Refresh cancelled.' : '',
        });
      }

      fetch();
    } catch (err) {
      setError(err?.response?.data?.detail || 'Could not load products for Google Merchant refresh.');
      setSyncSummary(null);
    } finally {
      setSyncingAll(false);
    }
  };

  // Sort is excluded on purpose: reordering the list hides nothing, so
  // offering to "clear" it would imply results are being kept back.
  const filtered = Boolean(search || category || status);

  const clearFilters = () => {
    setPage(1); setSearch(''); setCategory(''); setStatus('');
  };

  const pageSize = 24;
  const totalPages = Math.max(1, Math.ceil((data.count || 0) / pageSize));

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-accent text-xs font-black uppercase tracking-widest mb-1">Admin Panel</p>
          <h1 className="text-2xl font-black text-gray-900 dark:text-zinc-100">Products</h1>
          <p className="text-gray-500 dark:text-zinc-400 text-sm mt-1">
            {loading ? '—'
              : `${data.count} product${data.count !== 1 ? 's' : ''}${filtered ? ' match' : ''}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {syncingAll ? (
            <button type="button" onClick={() => { syncCancelRef.current = true; }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-white/15 bg-white dark:bg-zinc-900 text-gray-700 dark:text-zinc-200 text-sm font-bold hover:bg-gray-50 dark:hover:bg-white/5 transition">
              <X size={16} /> Cancel Refresh
            </button>
          ) : (
            <button type="button" onClick={handleRefreshAllGoogle}
              title="Refresh and push all active products with List on Google Merchant turned ON"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-gray-800 dark:text-zinc-100 text-sm font-bold hover:border-accent/50 hover:text-accent transition shadow-sm">
              <RefreshCw size={16} /> Refresh All on Google
            </button>
          )}
          <button onClick={() => navigate('/admin/products/new')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-accent text-white text-sm font-bold hover:brightness-110 transition shadow-sm">
            <Plus size={18} /> Upload New Product
          </button>
        </div>
      </div>

      {syncSummary && (
        <div className={`mb-5 px-4 py-3.5 rounded-2xl border text-sm ${
          syncSummary.failed > 0
            ? 'border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/10 text-red-800 dark:text-red-300'
            : syncSummary.phase === 'done'
              ? 'border-green-200 dark:border-green-500/20 bg-green-50 dark:bg-green-500/10 text-green-800 dark:text-green-300'
              : 'border-blue-200 dark:border-blue-500/20 bg-blue-50 dark:bg-blue-500/10 text-blue-800 dark:text-blue-300'
        }`}>
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <p className="font-bold flex items-center gap-2">
                {syncSummary.phase === 'done'
                  ? (syncSummary.failed > 0 ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />)
                  : <Loader size={16} className="animate-spin" />}
                {syncSummary.phase === 'loading' && 'Checking active products flagged for Google Merchant…'}
                {syncSummary.phase === 'running' && `Refreshing on Google Merchant: ${syncSummary.done} / ${syncSummary.total}…`}
                {syncSummary.phase === 'done' && (
                  syncSummary.total === 0
                    ? (syncSummary.message || 'Nothing to refresh.')
                    : `Google refresh finished — ${syncSummary.ok} listed, ${syncSummary.failed} failed${syncSummary.skipped ? `, ${syncSummary.skipped} skipped (toggle OFF)` : ''}.`
                )}
              </p>
              {syncSummary.phase === 'done' && syncSummary.message && syncSummary.total > 0 && (
                <p className="text-xs font-semibold opacity-90">{syncSummary.message}</p>
              )}
              {syncSummary.errors?.length > 0 && (
                <ul className="mt-1.5 space-y-1 text-xs">
                  {syncSummary.errors.map((e, idx) => (
                    <li key={idx} className="break-words">
                      <span className="font-bold">{e.name}:</span> {e.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {syncSummary.phase === 'done' && (
              <button type="button" onClick={() => setSyncSummary(null)} aria-label="Dismiss refresh summary"
                className="p-1 rounded-lg opacity-70 hover:opacity-100">
                <X size={15} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Search, filters and sort on one line, wrapping to their own rows on a
          phone. Every one of them resets to page 1 — filtering while on page 3
          otherwise lands on an empty list that looks like "no results". */}
      <div className="flex flex-wrap items-center gap-3 mb-6">
        {/* text-base on phones: under 16px makes iOS Safari zoom in on focus. */}
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => { setPage(1); setSearch(e.target.value); }}
            placeholder="Search by product name or SKU…"
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-900 text-base sm:text-sm text-gray-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-accent/40" />
        </div>

        <FilterSelect icon={FolderTree} label="Filter by category"
          value={category} onChange={v => { setPage(1); setCategory(v); }}>
          <option value="">All categories</option>
          {categories.filter(c => !c.parent).map(main => (
            <optgroup key={main.id} label={main.name}>
              <option value={main.id}>{main.name} (all)</option>
              {categories.filter(c => c.parent === main.id).map(sub => (
                <option key={sub.id} value={sub.id}>{main.name} → {sub.name}</option>
              ))}
            </optgroup>
          ))}
        </FilterSelect>

        <FilterSelect icon={ToggleLeft} label="Filter by status"
          value={status} onChange={v => { setPage(1); setStatus(v); }}>
          <option value="">Active &amp; inactive</option>
          <option value="true">Active only</option>
          <option value="false">Inactive only</option>
        </FilterSelect>

        <FilterSelect icon={ArrowUpDown} label="Sort products"
          value={sort} onChange={v => { setPage(1); setSort(v); }}>
          {SORTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </FilterSelect>

        {filtered && (
          <button onClick={clearFilters}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-gray-500 dark:text-zinc-400 hover:text-accent transition">
            <X size={15} /> Clear
          </button>
        )}
      </div>

      {error && (
        <div className="mb-4 px-4 py-3 rounded-xl border border-red-200 dark:border-red-500/20 bg-red-50 dark:bg-red-500/10 text-sm font-semibold text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-400"><Loader className="animate-spin" /></div>
      ) : !data.results.length ? (
        <div className="text-center py-20 text-gray-400">
          <Package size={40} className="mx-auto mb-3 opacity-40" />
          <p className="font-semibold">No products found</p>
          {/* Without this an admin who filtered to an empty combination has no
              hint that the catalogue is not simply empty. */}
          {filtered && (
            <button onClick={clearFilters} className="mt-3 text-sm font-bold text-accent hover:underline">
              Clear search and filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {data.results.map(p => (
            <div key={p.id}
              className="flex flex-wrap items-center gap-x-4 gap-y-3 bg-white dark:bg-zinc-900 border border-gray-100 dark:border-white/5 rounded-2xl p-3 hover:shadow-md transition-shadow">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl overflow-hidden bg-gray-100 dark:bg-zinc-800 shrink-0 flex items-center justify-center">
                {p.thumb ? <img src={p.thumb} alt={p.name} className="w-full h-full object-cover" />
                         : <ImageOff size={20} className="text-gray-300" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-900 dark:text-zinc-100 truncate">{p.name}</p>
                <p className="text-sm text-gray-500 dark:text-zinc-400 truncate">
                  {p.category_name || 'No category'} · {p.variation_count} variation{p.variation_count !== 1 ? 's' : ''} · MOQ {p.moq}
                </p>
              </div>
              {/* On a phone these drop to a full-width row of their own rather
                  than squeezing the product name to nothing. */}
              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Read-only here: the toggle itself lives in the editor,
                    where the price and image it depends on can be fixed.
                    Without this the client would have to open all 200
                    products to find which ones reached Google. */}
                <MerchantBadge status={p.merchant_status} />
                <ReadinessBadge readiness={p.merchant_readiness} status={p.merchant_status}
                  onFix={() => navigate(`/admin/products/${p.id}?fix=next`)} />
                <StatusToggle active={p.is_active} busy={busyId === p.id}
                  onToggle={() => toggleActive(p)} />
                <button onClick={() => navigate(`/admin/products/${p.id}`)}
                  className="inline-flex items-center justify-center gap-1.5 ml-auto sm:ml-0 px-4 py-2.5 rounded-xl border border-gray-200 dark:border-white/10 text-sm font-semibold text-gray-700 dark:text-zinc-200 hover:bg-gray-50 dark:hover:bg-white/5 transition shrink-0">
                  <Pencil size={15} /> Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-8">
          <button disabled={page <= 1} onClick={() => setPage(p => p - 1)}
            className="p-2 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"><ChevronLeft size={18} /></button>
          <span className="text-sm text-gray-600 dark:text-zinc-400 font-semibold">Page {page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}
            className="p-2 rounded-lg border border-gray-200 dark:border-white/10 disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-white/5"><ChevronRight size={18} /></button>
        </div>
      )}
    </div>
  );
}
