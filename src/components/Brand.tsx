export function BrandLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg className="ig-logo-svg" width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="url(#iggrad)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <defs>
          <linearGradient id="iggrad" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#f58529" />
            <stop offset="45%" stopColor="#dd2a7b" />
            <stop offset="75%" stopColor="#8134af" />
            <stop offset="100%" stopColor="#515bd4" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="20" height="20" rx="6" />
        <circle cx="12" cy="12" r="4.5" />
        <circle cx="17.5" cy="6.5" r="1.2" fill="#dd2a7b" stroke="none" />
      </svg>
      {!compact && <span className="ig-brand">InstaChat</span>}
    </div>
  );
}
