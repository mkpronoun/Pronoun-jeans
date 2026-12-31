import { Link, useLocation } from 'react-router-dom';
import { Phone, Search, ShoppingBag } from 'lucide-react';
import Seo from '../components/seo/Seo';
import WhatsAppIcon from '../components/ui/WhatsAppIcon';
import { usePrerenderReady } from '../hooks/usePrerenderReady';
import { BUSINESS, WHATSAPP_ENQUIRY, waHref } from '../content/seoContent';

const NotFound = () => {
  const { pathname } = useLocation();
  usePrerenderReady();

  return (
    <div className="min-h-[75vh] bg-gray-50 dark:bg-zinc-950 flex items-center justify-center px-4 py-12">
      {/* Canonical tracks the URL that missed, so the tag stays honest even
          though noindex means Google will not act on it. */}
      <Seo
        title="Page Not Found"
        description="Ye page nahi mila. Browse the Pronoun Jeans wholesale catalogue of men's cargo pants, trousers, shorts and boxers, or contact our team on WhatsApp."
        canonical={pathname}
        noindex
      />
      <div className="w-full max-w-xl text-center">

        {/* 404 number — large, understated, on-brand */}
        <div className="relative mb-5 select-none">
          <span className="text-[7.5rem] sm:text-[10rem] font-black tracking-tighter text-gray-100 dark:text-zinc-800 leading-none block">
            404
          </span>
          {/* Accent underline bar — brand red */}
          <span className="absolute bottom-3 left-1/2 -translate-x-1/2 w-16 h-1 bg-accent rounded-full" />
        </div>

        {/* Brand badge + icon */}
        <div className="flex flex-col items-center gap-3 mb-5">
          <span className="text-xs font-black uppercase tracking-[0.22em] text-accent">
            PRO-NOUN®
          </span>
          <div className="w-12 h-12 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-white/10 shadow-sm flex items-center justify-center">
            <Search className="w-5 h-5 text-gray-400 dark:text-zinc-500" />
          </div>
        </div>

        {/* Heading */}
        <h1 className="text-gray-900 dark:text-zinc-100 text-2xl sm:text-3xl font-black mb-3 tracking-tight">
          Ye page nahi mila
        </h1>

        {/* Subtext */}
        <p className="text-gray-500 dark:text-zinc-400 text-sm sm:text-base leading-relaxed mb-8 max-w-md mx-auto">
          Yeh link galat hai ya page move ho chuka hai. Hamara wholesale catalogue dekhein ya seedha team se contact karein.
        </p>

        {/* CTAs */}
        <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center gap-3">
          <Link
            to="/catalog"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-accent hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl transition-colors text-sm"
          >
            <ShoppingBag className="w-4 h-4" />
            Wholesale Catalogue
          </Link>
          <Link
            to="/contact"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-white dark:bg-zinc-900 hover:bg-gray-50 dark:hover:bg-zinc-800 border border-gray-200 dark:border-white/10 text-gray-800 dark:text-zinc-200 font-semibold px-6 py-3 rounded-xl transition-colors text-sm"
          >
            <Phone className="w-4 h-4" />
            Contact
          </Link>
          <a
            href={waHref(BUSINESS.whatsapp, WHATSAPP_ENQUIRY)}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-[#25D366] hover:bg-[#1fb858] text-white font-bold px-6 py-3 rounded-xl transition-colors text-sm"
          >
            <WhatsAppIcon className="w-4 h-4" />
            WhatsApp
          </a>
        </div>

      </div>
    </div>
  );
};

export default NotFound;