import { ImageResponse } from "next/og";
import { ARROW_HEAD, TREND } from "./iconShape";

// The app icon, drawn in code (no image files): a minimal black and white design, just a
// fine white trend line rising to an arrowhead (progress) on a solid black background.
//
// This file is the design. The icons the phone actually uses are plain PNG files in public/
// (apple-touch-icon.png, icon-192.png, icon-512.png): after changing the design here, run
// `npm run dev`, then `npm run icons` to redraw them.
//
// iPhones let a web app have only ONE home-screen icon (it can't switch between
// light and dark), so this black icon is used for the home screen and every
// browser tab. Keep the background black: in dark mode an iPhone swaps a white
// background for black but leaves the line alone, so a black line disappears.
//
// Note: the image renderer only allows plain SVG tags inside <svg> (no React
// fragments or custom components), so everything is wrapped in <g> groups.


const LINE = "#ffffff";
const BACKGROUND = "#000000";

function iconSvg(size: number) {
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <rect width="512" height="512" fill={BACKGROUND} />

      {/* the fine white trend arrow */}
      <g stroke={LINE} strokeWidth="30" strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points={TREND} />
        <polyline points={ARROW_HEAD} />
      </g>
    </svg>
  );
}

export function renderIcon(size: number) {
  return new ImageResponse(
    <div style={{ display: "flex", width: "100%", height: "100%" }}>{iconSvg(size)}</div>,
    { width: size, height: size },
  );
}
