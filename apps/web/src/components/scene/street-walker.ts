import { Group } from "three";
import { assemble, ball, bar, box, post, type Finishes } from "./street-kit";
import type { Rider } from "./street-movers";

// Someone on foot, with or without a long cane, in the same proportions as the person in the
// wheelchair. The side view for the flat pages is in scripts/pictures/figures.ts.

const [SKIN, COAT, JEANS, HAIR, SHOE] = ["#b8795a", "#ffb93b", "#5d86bd", "#2e1f1b", "#f4ead6"];
const HIP = [1.25, 12.5] as const;

/** Faces along x. */
export const walkerBody = (finishes: Finishes, hasCane: boolean): Group =>
  assemble(
    [
      post([2.1, 1.8, 8.4], [HIP[0], 12, 0], COAT, { sides: 16 }),
      ball(2.1, [HIP[0], 20.2, 0], COAT),
      post([1.2, 1.4, 1.4], [HIP[0], 21.8, 0], "#e2654f"),
      ball(2.7, [HIP[0] + 0.4, 25.4, 0], SKIN),
      ball(2.85, [HIP[0] - 0.2, 26.1, 0], HAIR),
      ball(1.4, [HIP[0] - 2.4, 28.2, 0], HAIR),
      bar([HIP[0], 19.8, 2], [HIP[0] + 1.4, 15.8, 2.6], 1.7, COAT),
      bar([HIP[0] + 1.4, 15.8, 2.6], [hasCane ? 6.6 : 5.2, 14.4, 2.4], 1.5, COAT),
      ball(1, [hasCane ? 7 : 5.6, 14.3, 2.4], SKIN),
      ...(hasCane
        ? [
            bar([7, 14.8, 2.4], [12.6, 3.4, 2.4], 0.62, "#ffffff"),
            bar([12.6, 3.4, 2.4], [13.8, 1, 2.4], 0.72, "#ff6a55"),
          ]
        : []),
    ],
    finishes,
  );

/** One leg on its own, so that it can swing from the hip. */
export function walkerLeg(finishes: Finishes, isFront: boolean): Group {
  const [knee, foot] = isFront ? ([3.4, 3.1] as const) : ([-1.1, -3.4] as const);
  return assemble(
    [
      bar([HIP[0], HIP[1], 0], [knee, 7, 0], 2.5, JEANS),
      ball(1.2, [knee, 7, 0], JEANS),
      bar([knee, 7, 0], [foot, 1.6, 0], 2.1, JEANS),
      box([3.6, 1.5, 2], [foot + 0.8, 0, 0], SHOE, { bevel: 0.6 }),
    ],
    finishes,
  );
}

const STRIDE = 13;

/** The same person as something that travels along z. */
export function buildWalker(finishes: Finishes, hasCane: boolean): Rider {
  const legs = [true, false].map((isFront) => {
    const hip = new Group();
    const leg = walkerLeg(finishes, isFront);
    leg.position.set(-HIP[0], -HIP[1], 0);
    hip.position.set(HIP[0], HIP[1], isFront ? 1.2 : -1.2);
    hip.add(leg);
    return hip;
  });
  const turned = new Group();
  turned.add(walkerBody(finishes, hasCane), ...legs);
  turned.rotation.y = -Math.PI / 2;
  const group = new Group();
  group.add(turned);
  return {
    group,
    roll(distance, isMoving) {
      const swing = isMoving ? Math.sin((distance / STRIDE) * Math.PI) * 0.45 - 0.3 : 0;
      legs.forEach((leg, index) => leg.rotation.set(0, 0, index ? -swing : swing));
    },
    wave: () => {},
  };
}
