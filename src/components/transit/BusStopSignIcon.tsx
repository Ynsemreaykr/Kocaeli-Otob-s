/**
 * Direkli otobüs durağı tabelasını temsil eden özgün SVG ikon.
 * İkon rengi: #064E3B (brand), arka plan: #E8F5EC (mint).
 */
export function BusStopSignIcon({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const boxCls = size === 'sm' ? 'size-8 rounded-lg' : 'size-9 rounded-xl';
  const svgSize = size === 'sm' ? 19 : 22;
  return (
    <span
      className={`grid shrink-0 place-items-center bg-mint text-brand ${boxCls}`}
      aria-hidden="true"
    >
      <svg
        width={svgSize}
        height={svgSize}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Tabela çerçevesi */}
        <rect x="4" y="2.5" width="16" height="13.5" rx="3" stroke="currentColor" strokeWidth="1.8" fill="#FFFFFF" />
        {/* Tabela içi sade otobüs simgesi */}
        <rect x="7.5" y="5" width="9" height="7" rx="1.6" fill="currentColor" />
        <rect x="8.8" y="6.2" width="6.4" height="2.6" rx="0.6" fill="#E8F5EC" />
        <circle cx="9.6" cy="10.4" r="0.7" fill="#FFFFFF" />
        <circle cx="14.4" cy="10.4" r="0.7" fill="#FFFFFF" />
        <path d="M8.8 12v1.2M15.2 12v1.2" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        {/* Durak direği ve tabanı */}
        <path d="M12 16v5.5M9 21.5h6" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    </span>
  );
}
