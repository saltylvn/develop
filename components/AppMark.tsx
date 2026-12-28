import { ARROW_HEAD, TREND } from "@/lib/iconShape";

// The app's mark, small: the white trend arrow on black, the same drawing as the home-screen icon.
// The hairline keeps the black square visible on the dark page.
export default function AppMark({ size }: { size: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 512 512"
      className="rounded-lg border border-border-strong"
    >
      <rect width="512" height="512" fill="#000000" />
      <g stroke="#ffffff" strokeWidth="34" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points={TREND} />
        <polyline points={ARROW_HEAD} />
      </g>
    </svg>
  );
}
