import { Group, InstancedMesh, MathUtils, Matrix4, Mesh, Plane, Vector3 } from "three";
import { clamp, dollars, UNIT_COSTS } from "@/components/home/block-story";
import { planFor, type Story } from "@/components/home/how-it-works";
import { DOLLAR_STEP, MAX_DOLLARS } from "@/lib/city-planning";
import { STAGE_COLORS } from "@/lib/stage-colors";
import {
  buildTag,
  drawTag,
  during,
  falling,
  GOLD,
  isOn,
  popped,
  reach,
  type Station,
  type Supplies,
} from "./step-models";
import { buildTree } from "./street-greenery";
import { buildRibbon } from "./street-ground";
import { buildHomes, buildHouse, type Block } from "./street-homes";
import { assemble, box, post, type Finishes, type Part } from "./street-kit";
import { buildLibrary } from "./street-library";
import { buildBits, buildRider } from "./street-movers";

// The third station: a model of a few blocks, and a stack of coins. The money puts repairs in, and
// someone sets off as soon as a trip opens.

/** The model is built in the units of the street corner, and shown this much smaller. */
const TILE = 0.27;
const MIDDLE = { x: 124, z: 121 } as const;
const TURN = -0.2;
/** The height of the sidewalk, and the middle of the one that all trips follow. */
const WALK = 3;
const WAY = 92;
const CROSSING = 168;
const HOMES: readonly Block[] = [
  { x: 168, y: 0, width: 80, depth: 66, height: 66, style: 4, roof: 0 },
];
/** The slab lies on both trips, the two ramps on the one to the library. */
const REPAIRS = [
  { kind: "slab", z: 198, cost: UNIT_COSTS.trip_hazard_fix, from: 1 },
  { kind: "ramp", z: 138, cost: UNIT_COSTS.curb_ramp, from: 2 },
  { kind: "ramp", z: 80, cost: UNIT_COSTS.curb_ramp, from: 2 },
] as const;
const DOOR = [WAY, 228] as const;
const TRIPS = {
  park: along([DOOR, [WAY, CROSSING], [160, CROSSING], [204, 192]]),
  library: along([DOOR, [WAY, 80], [62, 80]]),
} as const;
/** How far one gets on the way to the park before the slab, and until the two trips part. */
const STOPS_AT = 11;
const PARTS_AT = DOOR[1] - CROSSING;
const ROLL_PER_S = 95;
const COIN = { radius: 5.4, tall: 1.55, dollars: 500 } as const;
const STACK = { x: 53, z: 10, count: MAX_DOLLARS / COIN.dollars } as const;
const PARTY = ["#5ce6a1", "#ffd58a", "#ff8b78", "#ffffff"] as const;
/** A press on the coins that moves less than this is a click, and adds one. */
const CLICK_REACH = 1;

/** A way through some places, with its corners rounded off. */
function along(places: readonly (readonly [x: number, z: number])[]) {
  const ROUND = 7;
  const legs = places.slice(1).map((to, index) => {
    const from = places[index]!;
    return { from, to, length: Math.hypot(to[0] - from[0], to[1] - from[1]) };
  });
  const length = legs.reduce((sum, leg) => sum + leg.length, 0);
  const at = (distance: number) => {
    let left = clamp(distance / length) * length;
    const leg = legs.find((each) => {
      if (left <= each.length) return true;
      left -= each.length;
      return false;
    })!;
    const share = left / leg.length;
    return [
      MathUtils.lerp(leg.from[0], leg.to[0], share),
      MathUtils.lerp(leg.from[1], leg.to[1], share),
    ] as const;
  };
  return {
    length,
    place(distance: number) {
      const round = Math.min(ROUND, distance + 0.01, length - distance + 0.01);
      const [before, after] = [at(distance - round), at(distance + round)];
      const [x, y] = [(before[0] + after[0]) / 2, (before[1] + after[1]) / 2];
      const isOnRoad = (x > 104 && x < 144) || (y > 88 && y < 130);
      return {
        x,
        y,
        height: isOnRoad ? 0.6 : WALK,
        heading: Math.atan2(after[0] - before[0], after[1] - before[1]),
      };
    },
  };
}

function buildTile(finishes: Finishes): Group {
  const walks = [
    [-8, -8, 112, 96],
    [144, -8, 112, 96],
    [-8, 130, 112, 120],
    [144, 130, 112, 120],
  ] as const;
  const stripes = [0, 1, 2, 3].flatMap((index): readonly Part[] => [
    box([18, 0.4, 5], [WAY, 0, 95 + index * 9.4], "#dfe8e4"),
    box([5, 0.4, 18], [111 + index * 9, 0, CROSSING], "#dfe8e4"),
  ]);
  const tile = assemble(
    [
      box([272, 14, 266], [MIDDLE.x, -14, MIDDLE.z], "#223038", { bevel: 4 }),
      ...walks.map(([x, z, w, d]) =>
        box([w, WALK, d], [x + w / 2, 0, z + d / 2], "#8fa1a2", { bevel: 1 }),
      ),
      ...stripes,
      // The crossing to the park has had its ramps for long.
      ...[101, 147].map((x) => box([9, 0.8, 18], [x, WALK - 0.4, CROSSING], "#c9d6d4")),
      box([84, 1, 88], [210, WALK, 194], "#2f7a58", { bevel: 0.4 }),
      box([70, 1.3, 13], [180, WALK, 186], "#c9bda8", { turn: [0, -0.32, 0], bevel: 0.4 }),
      box([66, 1, 80], [36, WALK, 190], "#2f7a58", { bevel: 0.4 }),
      // A bench at the end of the path.
      box([20, 1.4, 6], [214, WALK + 5, 178], "#a5673f", { bevel: 0.5 }),
      box([20, 6, 1.2], [214, WALK + 7, 175], "#a5673f", { bevel: 0.5 }),
      ...[206, 222].map((x) => box([1.4, 5, 5], [x, WALK, 178], "#2c444c")),
    ],
    finishes,
  );
  const house = buildHouse(finishes);
  house.scale.setScalar(0.82);
  house.position.set(34, WALK, 212);
  tile.add(
    house,
    ...[
      { x: 232, z: 170, size: 0.85 },
      { x: 240, z: 214, size: 0.7 },
      { x: 22, z: 156, size: 0.72 },
    ].map(({ x, z, size }, index) => {
      const { group } = buildTree(finishes, index + 3, size);
      group.position.set(x, WALK, z);
      return group;
    }),
  );
  return tile;
}

/** One repair: what is wrong today, what the money puts in its place, and its price. */
function buildRepair(finishes: Finishes, { kind, z, cost, from }: (typeof REPAIRS)[number]) {
  const isSlab = kind === "slab";
  const domes = [-7, 0, 7].flatMap((x) =>
    [-4.6, 1.2].map((dz) => post([1.7, 2.4, 1.8], [x, 2.8, dz], "#ffd887", { sides: 12 })),
  );
  const broken = assemble(
    isSlab
      ? [
          box([22, 3, 18], [0, 0, 0], "#dbe3e0", { bevel: 0.5 }),
          box([22.4, 1, 2], [0, 2.4, 8.6], "#ff8b78", { finish: "glow" }),
        ]
      : [box([22, 6.4, 5], [0, -1, 0], "#ff8b78", { bevel: 1 })],
    finishes,
  );
  // The curb of a ramp stands where the sidewalk meets the road.
  broken.position.set(WAY, WALK, isSlab ? z : z > 109 ? 132 : 86);
  if (isSlab) broken.rotation.x = -0.34;
  const mended = assemble(
    isSlab
      ? [
          box([23, 1.4, 19], [0, 0, 0], GOLD, { bevel: 0.5 }),
          box([19, 0.6, 15], [0, 1.2, 0], "#ffd887", { bevel: 0.2 }),
        ]
      : [box([22, 3.4, 17], [0, 0, 0], GOLD, { bevel: 1 }), ...domes],
    finishes,
  );
  mended.position.set(WAY, WALK, z);
  const pictures = [drawTag(dollars(cost)), drawTag(dollars(cost), true)] as const;
  const tag = buildTag(pictures[0], 22);
  return {
    z,
    from,
    broken,
    mended,
    pictures,
    tag,
    isPaid: false,
    /** Seconds since it was last paid for or given up. */
    since: 60,
  };
}

function buildCoins(finishes: Finishes) {
  const model = assemble(
    [
      post([COIN.radius, COIN.radius, COIN.tall], [0, 0, 0], GOLD, { sides: 32, finish: "metal" }),
      post([3.9, 3.9, 0.16], [0, COIN.tall, 0], "#ffd887", { sides: 32, finish: "metal" }),
    ],
    finishes,
  );
  const coins = new InstancedMesh(
    (model.children[0] as Mesh).geometry,
    finishes.metal,
    STACK.count,
  );
  coins.castShadow = true;
  coins.frustumCulled = false;
  const plate = assemble(
    [
      post([8.4, 9, 1.4], [0, 0, 0], "#31454d", { sides: 40 }),
      post([7, 7, 0.4], [0, 1.4, 0], "#4a6470", { sides: 40 }),
    ],
    finishes,
  );
  const target = reach([20, 44, 20]);
  const group = new Group();
  group.add(coins, plate, target);
  group.position.set(STACK.x, 0, STACK.z);
  /** Seconds since each coin was added, and negative while it is not there. */
  const ages = Array.from({ length: STACK.count }, () => -1);
  const matrix = new Matrix4();
  return {
    group,
    target,
    play(count: number, seconds: number, hover: number) {
      ages.forEach((age, index) => {
        const isThere = index < count;
        const isNext = index === 0 || ages[index - 1]! > 0.03;
        if (!isThere) ages[index] = -1;
        else if (age >= 0 || isNext) ages[index] = Math.max(0, age) + seconds;
        const now = ages[index]!;
        const size = now < 0 ? 0 : 1 + hover * 0.03;
        matrix.makeScale(size, size, size);
        matrix.setPosition(
          Math.sin(index * 2.1) * 0.6,
          1.8 + index * COIN.tall + falling(now, 0, 0.55) * 34,
          Math.cos(index * 1.7) * 0.6,
        );
        coins.setMatrixAt(index, matrix);
      });
      coins.instanceMatrix.needsUpdate = true;
    },
  };
}

export function buildPlan(supplies: Supplies): Station {
  const { finishes, onAct } = supplies;
  const group = new Group();
  const [holder, tile] = [new Group(), buildTile(finishes)];
  const homes = buildHomes(finishes, HOMES);
  const library = buildLibrary(finishes);
  library.group.scale.setScalar(0.6);
  library.group.position.set(38, WALK, 30);
  const repairs = REPAIRS.map((repair) => buildRepair(finishes, repair));
  const lines = {
    park: buildRibbon(STAGE_COLORS.route, (share) => TRIPS.park.place(share * TRIPS.park.length)),
    library: buildRibbon(STAGE_COLORS.route, (share) =>
      TRIPS.library.place(share * TRIPS.library.length),
    ),
    toSlab: buildRibbon(STAGE_COLORS.error, (share) => TRIPS.park.place(share * STOPS_AT)),
    toRamp: buildRibbon(STAGE_COLORS.error, (share) =>
      TRIPS.library.place(PARTS_AT + share * (CROSSING - 146)),
    ),
  };
  const rider = buildRider(finishes);
  // The places one can ask for: each brings the money that opens the way to it.
  const goals = [
    { place: "park", x: 212, z: 192, size: [80, 26, 80], tall: 34, at: 250 },
    { place: "library", x: 38, z: 34, size: [66, 48, 66], tall: 62, at: 9000 },
  ].map(({ place, x, z, size, tall, at }) => {
    const target = reach(size as [number, number, number]);
    target.position.set(x, WALK, z);
    const words = place === "park" ? "Park" : "Library";
    const pictures = [drawTag(words), drawTag(words, true)] as const;
    const tag = buildTag(pictures[0], 22);
    tag.sprite.position.set(x, tall, z);
    return { target, pictures, tag, dollars: at, hover: 0 };
  });
  tile.add(
    ...homes.groups,
    library.group,
    ...repairs.flatMap(({ broken, mended, tag }) => [broken, mended, tag.sprite]),
    ...Object.values(lines).map((line) => line.group),
    ...goals.flatMap(({ target, tag }) => [target, tag.sprite]),
    rider.group,
  );
  tile.scale.setScalar(TILE);
  tile.position.set(-MIDDLE.x * TILE, 14 * TILE, -MIDDLE.z * TILE);
  holder.add(tile);
  const coins = buildCoins(finishes);
  const bits = buildBits();
  const hintPicture = drawTag("Add money", true);
  const hint = buildTag(hintPicture, 7);
  hint.sprite.position.set(STACK.x, 14, STACK.z);
  group.add(holder, coins.group, bits.mesh, hint.sprite);

  let budget = 0;
  let opened: 0 | 1 | 2 = 0;
  let clock = 0;
  let trip: keyof typeof TRIPS = "park";
  let gone = 0;
  let rolled = 0;
  let heading = Math.PI;
  let arrived = 60;
  let hovered: "coins" | (typeof goals)[number] | null = null;
  let hover = 0;
  let held: { readonly budget: number; readonly y: number; isMoved: boolean } | null = null;
  const drawn = { park: 0, library: 0, toSlab: 0, toRamp: 0 };
  const spot = new Vector3();
  const upright = new Plane(new Vector3(0, 0, 1), -STACK.z);

  function light(): void {
    // More of the neighbourhood is awake with every trip that opens.
    const awake = 2 + opened * 2;
    homes.light((_, pane) => ((pane * 5) % 7 < awake ? 0.9 : 0), []);
  }

  /** Rolls on to wherever the way is open, back to the corner first if that is another way. */
  function ride(seconds: number): void {
    const wanted = opened === 2 ? "library" : "park";
    // The repairs come down before anyone sets off.
    const isReady = repairs.every(({ isPaid, since }) => !isPaid || since > 0.7);
    if (wanted !== trip && gone <= PARTS_AT) trip = wanted;
    const end = opened ? TRIPS[trip].length : STOPS_AT;
    const goal = wanted === trip ? end : PARTS_AT;
    const step = (goal > gone && !isReady ? 0 : ROLL_PER_S) * seconds;
    const before = gone;
    gone += MathUtils.clamp(goal - gone, -step, step);
    rolled += Math.abs(gone - before);
    const isMoving = gone !== before;
    const pose = TRIPS[trip].place(gone);
    const faces = pose.heading + (gone < before ? Math.PI : 0);
    if (isMoving) heading += Math.sin(faces - heading) * (1 - Math.exp(-seconds * 14));
    rider.group.position.set(pose.x, pose.height, pose.y);
    rider.group.rotation.y = heading;
    rider.roll(rolled, isMoving);
    const hasArrived = opened > 0 && gone === TRIPS[trip].length && wanted === trip;
    if (hasArrived && isMoving) {
      arrived = 0;
      spot.set(pose.x, pose.height + 26, pose.y);
      tile.localToWorld(spot).sub(group.position);
      bits.burst(
        { at: spot.clone(), count: 60, colors: PARTY, spread: 11, up: 24, fall: 26 },
        clock,
      );
    }
    arrived = hasArrived ? arrived + seconds : 60;
    rider.wave(during(arrived, 0, 2.2) % 1);
    library.openDoors(trip === "library" ? clamp((gone - TRIPS.library.length + 70) / 50) : 0);
  }

  function draw(line: keyof typeof lines, isShown: boolean, seconds: number): void {
    drawn[line] = MathUtils.clamp(drawn[line] + (isShown ? 1.3 : -4) * seconds, 0, 1);
    lines[line].draw(drawn[line], 1);
  }

  function playRepair(repair: (typeof repairs)[number], seconds: number, time: number): void {
    const { broken, mended, tag, pictures, z, isPaid } = repair;
    repair.since += seconds;
    const { since } = repair;
    // Money puts it in from above. Without it, it goes back up.
    const gone = isPaid ? 0 : during(since, 0, 0.35);
    mended.visible = isPaid || gone < 1;
    mended.position.y = WALK + (isPaid ? falling(since, 0) * 190 : gone ** 2 * 170);
    broken.visible = !isPaid || since < 0.16;
    broken.scale.setScalar(isPaid ? 1 : popped(since, 0.25, 0.4));
    const bump = isPaid ? Math.sin(during(since, 0.15, 0.4) * Math.PI) * 0.12 : 0;
    mended.scale.set(1 + bump, 1 - bump, 1 + bump);
    tag.sprite.position.set(WAY - 6, 30 + bump * 30, z);
    // Once it is paid for, the price makes room for whoever comes along.
    tag.show(
      popped(time, 1.2) * (1 - during(isPaid ? since : 0, 1.1, 1.4)),
      pictures[isPaid ? 1 : 0],
    );
  }

  return {
    group,
    pictures: [
      hintPicture,
      ...repairs.flatMap(({ pictures }) => pictures),
      ...goals.flatMap(({ pictures }) => pictures),
    ],
    show(story: Story, isSudden) {
      budget = story.budget;
      const plan = planFor(budget);
      const hasChanged = plan.opened !== opened;
      opened = plan.opened;
      repairs.forEach((repair) => {
        const isPaid = opened >= repair.from;
        if (isPaid !== repair.isPaid) repair.since = 0;
        repair.isPaid = isPaid;
        if (isSudden) repair.since = 60;
      });
      if (hasChanged || isSudden) light();
      if (!isSudden) return;
      trip = opened === 2 ? "library" : "park";
      gone = opened ? TRIPS[trip].length : STOPS_AT;
      heading = TRIPS[trip].place(gone).heading;
    },
    play(seconds, time) {
      clock += seconds;
      const up = popped(time, 0.35, 0.8);
      holder.scale.setScalar(up);
      holder.position.set(-6, 0, 0);
      holder.rotation.y = TURN - (1 - Math.min(1, up)) * 2;
      holder.updateWorldMatrix(true, true);
      repairs.forEach((repair) => playRepair(repair, seconds, time));
      ride(seconds);
      draw("park", opened > 0, seconds);
      draw("library", opened === 2, seconds);
      draw("toSlab", opened === 0 && time > 1.2, seconds);
      draw("toRamp", opened === 1, seconds);
      hover = MathUtils.damp(hover, hovered === "coins" ? 1 : 0, 12, seconds);
      const isUp = time > 0.9;
      coins.group.scale.setScalar(popped(time, 0.7));
      coins.play(isUp ? Math.round(budget / COIN.dollars) : 0, seconds, hover);
      hint.show(budget ? 0 : popped(time, 1.6) * (1 + hover * 0.08));
      goals.forEach((goal) => {
        goal.hover = MathUtils.damp(goal.hover, hovered === goal ? 1 : 0, 12, seconds);
        goal.tag.show(
          popped(time, 1.35) * (1 + goal.hover * 0.12),
          goal.pictures[hovered === goal ? 1 : 0],
        );
      });
      library.group.scale.setScalar(0.6 * (1 + goals[1]!.hover * 0.04));
      bits.move(clock);
    },
    point(sight) {
      if (held && sight?.ray.intersectPlane(upright, spot)) {
        const lifted = spot.y - held.y;
        held.isMoved ||= Math.abs(lifted) > CLICK_REACH;
        const wanted = held.budget + (lifted / COIN.tall) * COIN.dollars;
        const inSteps = Math.round(wanted / DOLLAR_STEP) * DOLLAR_STEP;
        const next = MathUtils.clamp(inSteps, 0, MAX_DOLLARS);
        if (held.isMoved && next !== budget) onAct({ kind: "budget", dollars: next });
        return "grabbing";
      }
      hovered = isOn(sight, coins.target)
        ? "coins"
        : (goals.find(({ target }) => isOn(sight, target)) ?? null);
      if (!hovered) return "";
      return hovered === "coins" ? "grab" : "pointer";
    },
    press(sight) {
      if (!isOn(sight, coins.target) || !sight.ray.intersectPlane(upright, spot)) return;
      held = { budget, y: spot.y, isMoved: false };
    },
    release() {
      if (held && !held.isMoved)
        onAct({ kind: "budget", dollars: Math.min(MAX_DOLLARS, budget + COIN.dollars) });
      else if (!held && hovered && hovered !== "coins")
        onAct({ kind: "budget", dollars: hovered.dollars });
      held = null;
    },
    cancel() {
      held = null;
    },
  };
}
