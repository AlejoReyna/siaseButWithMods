export function BrandMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="4" y="4" width="20" height="20" rx="6.5" />
      <path d="M9.5 11.2c0-1.6 1.8-2.7 4.5-2.7 2.4 0 4.2.9 4.5 2.4" />
      <path d="M9.5 11.2c0 2.1 2.2 2.5 4.5 2.8 2.3.3 4.5.8 4.5 2.8 0 1.6-1.9 2.7-4.5 2.7-2.4 0-4.2-.9-4.5-2.3" />
    </svg>
  );
}
