export function FireTowerIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Tower cabin / lookout */}
      <rect x="7" y="2" width="10" height="6" rx="1" />
      {/* Window */}
      <line x1="9" y1="5" x2="15" y2="5" />
      {/* Roof peak */}
      <path d="M6 2 L12 0 L18 2" />
      {/* Left leg */}
      <line x1="8" y1="8" x2="4" y2="24" />
      {/* Right leg */}
      <line x1="16" y1="8" x2="20" y2="24" />
      {/* Center post */}
      <line x1="12" y1="8" x2="12" y2="24" />
      {/* Cross brace 1 */}
      <line x1="6" y1="14" x2="18" y2="14" />
      {/* Cross brace 2 */}
      <line x1="5" y1="19" x2="19" y2="19" />
    </svg>
  );
}
