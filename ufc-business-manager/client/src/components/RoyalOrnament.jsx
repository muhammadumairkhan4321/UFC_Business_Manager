import React from 'react';

/**
 * Subtle gold floral corner ornament matching UFC's royal crockery motif.
 */
export function GoldFloralCorner({ className = '' }) {
  return (
    <svg
      viewBox="0 0 80 80"
      className={`pointer-events-none select-none ${className}`}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 4C28 4 48 16 64 36C46 28 28 24 12 24C20 38 24 54 24 72C12 54 4 32 4 4Z"
        stroke="#C9A227"
        strokeOpacity="0.45"
        strokeWidth="1.2"
        fill="#C9A227"
        fillOpacity="0.08"
      />
      <circle cx="14" cy="14" r="3.5" fill="#D4AF37" fillOpacity="0.55" />
      <path
        d="M14 6C17 10 17 18 14 22C11 18 11 10 14 6Z"
        fill="#FAF7F0"
        fillOpacity="0.6"
        stroke="#C9A227"
        strokeOpacity="0.4"
        strokeWidth="0.8"
      />
      <path
        d="M6 14C10 11 18 11 22 14C18 17 10 17 6 14Z"
        fill="#FAF7F0"
        fillOpacity="0.6"
        stroke="#C9A227"
        strokeOpacity="0.4"
        strokeWidth="0.8"
      />
    </svg>
  );
}

/**
 * Subtle white rose & gold leaf decoration for luxury section headers.
 */
export function WhiteRoseCrest({ className = 'w-8 h-8' }) {
  return (
    <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="21" stroke="#C9A227" strokeWidth="1.2" strokeOpacity="0.65" />
      <path
        d="M24 12C29 14 32 19 29 24C34 25 35 31 30 34C26 37 22 37 18 34C13 31 14 25 19 24C16 19 19 14 24 12Z"
        fill="#FAF7F0"
        stroke="#C9A227"
        strokeWidth="1.1"
      />
      <circle cx="24" cy="24" r="4.5" fill="#F4EDE0" stroke="#C9A227" strokeWidth="1" />
      <path d="M12 34C15 31 18 32 20 35" stroke="#C9A227" strokeWidth="1.2" strokeLinecap="round" />
      <path d="M36 34C33 31 30 32 28 35" stroke="#C9A227" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function ModuleBanner({ title, subtitle, actions = null }) {
  return (
    <div className="relative overflow-hidden rounded-xl bg-[#0B0B0D] text-white border border-[#C9A227]/50 px-6 py-5 mb-6 shadow-md">
      <GoldFloralCorner className="absolute top-0 left-0 w-16 h-16 opacity-60" />
      <GoldFloralCorner className="absolute bottom-0 right-0 w-16 h-16 opacity-60 rotate-180" />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <WhiteRoseCrest className="w-10 h-10 shrink-0" />
          <div>
            <h1 className="font-royal text-2xl font-bold tracking-wide text-[#E8CC6E]">
              {title}
            </h1>
            {subtitle && (
              <p className="text-sm text-[#FAF7F0]/80 mt-0.5">{subtitle}</p>
            )}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}

export function StatusBadge({ status }) {
  const map = {
    paid: 'bg-[#141418] text-[#E8CC6E] border-[#C9A227]',
    completed: 'bg-[#141418] text-[#E8CC6E] border-[#C9A227]',
    saleable: 'bg-[#FAF7F0] text-[#7A5C12] border-[#C9A227]',
    partial: 'bg-[#F4EDE0] text-[#7A5C12] border-[#C9A227]/70',
    partially_returned: 'bg-[#F4EDE0] text-[#7A5C12] border-[#C9A227]/70',
    unpaid: 'bg-[#8B2635]/10 text-[#8B2635] border-[#8B2635]/40',
    damaged: 'bg-[#8B2635]/10 text-[#8B2635] border-[#8B2635]/40',
    returned: 'bg-[#8B2635]/10 text-[#8B2635] border-[#8B2635]/40',
    disposed: 'bg-[#141418]/10 text-[#141418]/70 border-[#141418]/25',
    logged: 'bg-[#8B2635]/10 text-[#8B2635] border-[#8B2635]/40',
  };
  const cls = map[String(status || '').toLowerCase()] || 'bg-[#FAF7F0] text-[#141418] border-[#C9A227]/50';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border uppercase tracking-wider ${cls}`}>
      {String(status || '').replace(/_/g, ' ')}
    </span>
  );
}
