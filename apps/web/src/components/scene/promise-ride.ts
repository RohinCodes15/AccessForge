import { Group, MathUtils } from "three";
import type { Act, Examples } from "@/components/about/promise-state";
import { during, isOn, popped, reach, type Kit, type Station } from "./step-models";
import { buildTree } from "./street-greenery";
import { buildHouse } from "./street-homes";
import { assemble, box, post, slice, type Finishes } from "./street-kit";
import { buildRider } from "./street-movers";

// The fourth promise: someone rolls past three pinwheels, which the wind of it turns. With less
// motion the same trip is over at once, and nothing turns.

const WAY = { from: -36, to: 40, z: 17 } as const;
const RIDER_SIZE = 1.25;
const TRIP_S = 3.2;
const STARTS_AT = 1.1;
const PINWHEELS = [
  { x: -21, color: "#ffb93b" },
  { x: 2, color: "#ff8b78" },
  { x: 25, color: "#74e0ab" },
] as const;
/** How near the traveler has to come, and how soon the wheel is still again. */
const WIND = { reach: 13, speed: 17, dies: 1.15 } as const;

function buildPinwheel(finishes: Finishes, { x, color }: (typeof PINWHEELS)[number]) {
  const wheel = new Group();
  [0, 1, 2, 3].forEach((index) => {
    const blade = assemble(
      [
        slice(
          [
            [0, 0],
            [8, 0.4],
            [6, 6],
          ],
          0.4,
          [0, 0, 0],
          index % 2 ? "#eef3ee" : color,
        ),
      ],
      finishes,
    );
    blade.rotation.z = (index * Math.PI) / 2;
    wheel.add(blade);
  });
  wheel.add(
    assemble(
      [post([1.1, 1.1, 1.2], [0, 0, -0.2], "#31454d", { turn: [Math.PI / 2, 0, 0], sides: 14 })],
      finishes,
    ),
  );
  wheel.position.set(0, 21, 1.4);
  const model = assemble([post([0.5, 0.6, 21], [0, 0, 0], "#c9bda8", { sides: 8 })], finishes);
  model.add(wheel);
  model.position.set(x, 0, 4);
  return { model, wheel, speed: 0 };
}

export function buildRide({ finishes }: Kit, onAct: (act: Act) => void): Station<Examples> {
  const group = new Group();
  const ground = assemble(
    [
      box([112, 0.8, 34], [0, 0, -17], "#2f7a58", { bevel: 0.4 }),
      box([15, 0.9, 40], [27, 0, -12], "#c9bda8", { bevel: 0.4 }),
    ],
    finishes,
  );
  const house = buildHouse(finishes);
  house.scale.setScalar(0.56);
  house.rotation.y = -Math.PI / 2;
  house.position.set(27, 0.6, -19);
  const { group: tree, crown } = buildTree(finishes, 4, 0.78);
  tree.position.set(-14, 0.6, -20);
  const wheels = PINWHEELS.map((wheel) => buildPinwheel(finishes, wheel));
  const rider = buildRider(finishes);
  const target = reach([20, 32, 20]);
  rider.group.add(target);
  group.add(ground, house, tree, rider.group, ...wheels.map(({ model }) => model));

  let trips = 0;
  let isCalm = false;
  /** Seconds since the last trip began. The first one begins by itself. */
  let since = 0;
  let hasBegun = false;
  let isHovered = false;
  let before = WAY.from as number;

  /** Every other trip goes back. */
  const isBack = () => trips % 2 === 1;

  return {
    group,
    pictures: [],
    show(examples, isSudden) {
      if (examples.trips !== trips) since = 0;
      trips = examples.trips;
      isCalm = examples.isCalm;
      if (isSudden && trips) since = 60;
    },
    play(seconds, time) {
      hasBegun ||= time > STARTS_AT;
      if (hasBegun) since = trips || since ? since + seconds : time - STARTS_AT;
      const share = isCalm && hasBegun ? 1 : MathUtils.smootherstep(since / TRIP_S, 0, 1);
      const way = isBack() ? 1 - share : share;
      const x = MathUtils.lerp(WAY.from, WAY.to, way);
      const isMoving = Math.abs(x - before) > 0.001 && !isCalm;
      const speed = seconds > 0 && !isCalm ? Math.min(1, Math.abs(x - before) / seconds / 30) : 0;
      before = x;
      const up = popped(time, 0.55, 0.7);
      rider.group.position.set(x, 0, WAY.z);
      rider.group.rotation.y = (isBack() ? -1 : 1) * (Math.PI / 2) - (isBack() ? -0.25 : 0.25);
      rider.group.scale.setScalar(RIDER_SIZE * up * (isHovered ? 1.04 : 1));
      rider.roll(x / RIDER_SIZE, isMoving);
      // A wave from the other side.
      rider.wave(isCalm ? 0 : during(since, TRIP_S, TRIP_S + 1.8) % 1);
      wheels.forEach((each, index) => {
        const isNear = Math.abs(PINWHEELS[index]!.x - x) < WIND.reach;
        if (isNear && speed > 0) each.speed = Math.max(each.speed, WIND.speed * speed);
        each.speed = isCalm ? 0 : MathUtils.damp(each.speed, 0, WIND.dies, Math.min(seconds, 1));
        each.wheel.rotation.z -= each.speed * Math.min(seconds, 0.05);
        each.model.scale.setScalar(popped(time, 0.4 + index * 0.12, 0.7));
      });
      const sway = isCalm
        ? 0
        : Math.sin(time * 1.7) * Math.max(...wheels.map((w) => w.speed)) * 0.004;
      crown.rotation.set(sway, 0, sway);
      house.scale.setScalar(0.56 * popped(time, 0.25, 0.8));
      tree.scale.setScalar(0.78 * popped(time, 0.35, 0.8));
    },
    point(sight) {
      isHovered = isOn(sight, target);
      return isHovered ? "pointer" : "";
    },
    press() {},
    release() {
      if (isHovered) onAct({ kind: "ride" });
    },
    cancel() {
      isHovered = false;
    },
  };
}
