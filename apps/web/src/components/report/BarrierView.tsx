import { memo } from "react";
import type { BarrierType } from "@/lib/barriers";

// One street corner per barrier type, as a camera would frame it. Rendered from the site's 3D
// street by scripts/render-pictures.mjs, without a sky. The frame is 400 by 400
// and its middle 400 by 300 also stands alone as a small picture.

const FRAME = 400;
/** What each view is about, in the frame: x, y, width, height. */
const FOCUS: Readonly<Record<BarrierType, readonly [number, number, number, number]>> = {
  missing_curb_ramp: [52, 222, 296, 74],
  surface_problem: [72, 204, 264, 110],
  obstruction: [82, 88, 224, 210],
  no_sidewalk: [40, 252, 304, 90],
  steep_slope: [48, 112, 312, 230],
};
const FOCUS_ARM = 22;

/**
 * The view through the camera, with the barrier in focus when `isFocused`. Kept between renders:
 * the report form shows ten of these and renders on every letter typed.
 */
export const BarrierView = memo(function BarrierView({
  type,
  isFocused = false,
  className = "",
}: {
  readonly type: BarrierType;
  readonly isFocused?: boolean;
  readonly className?: string;
}) {
  const [x, y, width, height] = FOCUS[type];
  const arm = FOCUS_ARM;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${FRAME} ${FRAME}`}
      preserveAspectRatio="xMidYMid slice"
      className={`af-night af-sky block [--horizon:34%] ${className}`}
    >
      <image href={`/pictures/barrier-${type}.webp`} width={FRAME} height={FRAME} />
      {isFocused ? (
        <path
          d={`M${x} ${y + arm}v${-arm}h${arm}M${x + width - arm} ${y}h${arm}v${arm}M${x + width} ${y + height - arm}v${arm}h${-arm}M${x + arm} ${y + height}h${-arm}v${-arm}`}
          className="af-spring-in origin-center fill-none stroke-lamp [transform-box:fill-box]"
          strokeWidth={6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
    </svg>
  );
});
