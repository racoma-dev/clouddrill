/** favicon.svg と同じ図形。 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect width="64" height="64" rx="14" className="fill-solid" />
      <g
        fill="none"
        className="stroke-on-solid"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M20 40h23a9 9 0 0 0 1.6-17.86A13 13 0 0 0 20 24.5 7.8 7.8 0 0 0 20 40Z" />
        <path d="M19 49h26" />
        <path d="m25 29 6 5 9-10" />
      </g>
    </svg>
  );
}
