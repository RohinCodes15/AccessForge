import {
  AdditiveBlending,
  CircleGeometry,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Plane,
  PlaneGeometry,
  TorusGeometry,
  Vector3,
  type Texture,
} from "three";
import { SUBJECTS, type Decision } from "@/components/home/how-it-works";
import { BARRIER_TYPE_LABELS } from "@/lib/barriers";
import {
  buildRing,
  buildTag,
  CORAL,
  DARK,
  drawTag,
  during,
  flat,
  FONT,
  GOLD,
  GREEN,
  INK,
  isOn,
  popped,
  reach,
  spotOn,
  type Station,
  type Supplies,
} from "./step-models";
import { drawMark, drawPaper, PAPER } from "./step-paper";
import { assemble, ball, bar, box, drawnTexture, post, type Finishes } from "./street-kit";

// The second station: a report on a clipboard, a glass that really magnifies it, two stamps, and
// the box that keeps every decision.

/** How high the middle of the paper is on the board. */
const PAPER_UP = 31;
const BOARD = { x: -9, z: -4, lean: -0.2, turn: 0.1 } as const;
const BOX = { x: 41, z: -16, top: 34 } as const;
const GLASS = { radius: 10.5, power: 2, away: 7 } as const;
/** From the paper towards the reader. */
const TO_READER = new Vector3(0.29, 0.24, 0.93);
/** Where the glass waits, and where a stamp lands when nobody says otherwise, on the paper. */
const REST = { x: -11, y: 5 } as const;
const MARK_AT = { x: 10.5, y: -17 } as const;
/** Seconds after a decision: the stamp hits and goes home, the report leaves, the next one comes. */
const HIT_S = 0.3;
const HOME_S = { from: 0.45, to: 1.05 } as const;
const LEAVES_S = { from: 1, to: 1.55, gone: 1.85 } as const;
const NEXT_S = 1.35;
const SWEEP_S = 2.4;
/** A press that moves less than this is a click. */
const CLICK_REACH = 3;
const STAMPS = {
  verified: { x: 26, z: 20, color: GREEN, button: "Verify" },
  rejected: { x: 46, z: 20, color: CORAL, button: "Reject" },
} as const;
const DECISIONS = ["verified", "rejected"] as const satisfies readonly Decision[];

function buildBoard(finishes: Finishes): Group {
  const board = assemble(
    [
      box([47, 64, 2.4], [0, 0, 0], "#a5673f", { bevel: 1 }),
      box([18, 6, 3], [0, 59, 1], "#c9d6d8", { bevel: 1, finish: "metal" }),
      box([8, 4, 3], [0, 64, 1], "#c9d6d8", { bevel: 1, finish: "metal" }),
      // What it leans on.
      bar([0, 50, -1], [0, 1, -20], 2, "#6d4227"),
    ],
    finishes,
  );
  board.position.set(BOARD.x, 0, BOARD.z);
  return board;
}

/** The archive: a box with a slot on top, where every decided report ends up. */
function buildArchive(finishes: Finishes): Group {
  const label = drawnTexture(512, 144, (pen) => {
    pen.fillStyle = INK;
    pen.beginPath();
    pen.roundRect(4, 4, 504, 136, 22);
    pen.fill();
    pen.fillStyle = DARK;
    pen.font = `800 84px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText("Audit log", 256, 78);
  });
  const { top } = BOX;
  const archive = assemble(
    [
      box([34, top - 2, 2], [0, 0, 6], "#2f5563", { bevel: 0.6 }),
      box([34, top, 2], [0, 0, -6], "#2f5563", { bevel: 0.6 }),
      ...[-16, 16].map((x) => box([2, top - 1, 12], [x, 0, 0], "#274956", { bevel: 0.6 })),
      box([35, 2.4, 2.6], [0, top - 3, 6.2], GOLD, { bevel: 0.6, finish: "metal" }),
    ],
    finishes,
  );
  const plate = flat(label, 25, 7);
  plate.position.set(0, top - 9.5, 7.3);
  archive.add(plate);
  archive.position.set(BOX.x, 0, BOX.z);
  return archive;
}

function buildGlass({ finishes, spot }: Supplies, map: Texture) {
  const { radius } = GLASS;
  const glass = assemble(
    [
      bar([-radius * 0.78, -radius * 0.78, 0], [-radius * 1.7, -radius * 1.7, 0], 3.2, "#8a4f2c"),
      bar([-radius * 0.7, -radius * 0.7, 0], [-radius * 0.95, -radius * 0.95, 0], 2.4, GOLD, {
        finish: "metal",
      }),
    ],
    finishes,
  );
  const rim = new Mesh(
    new TorusGeometry(radius, 1.1, 10, 48),
    new MeshStandardMaterial({ color: GOLD, metalness: 0.5, roughness: 0.3 }),
  );
  rim.castShadow = true;
  const lens = new Mesh(
    new CircleGeometry(radius, 48),
    new MeshBasicMaterial({ map, transparent: true }),
  );
  const glare = new Mesh(
    new PlaneGeometry(radius * 1.5, radius),
    new MeshBasicMaterial({
      map: spot,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    }),
  );
  glare.position.set(-radius * 0.3, radius * 0.45, 0.3);
  glass.add(rim, lens, glare);
  return { glass, lens };
}

function buildStamp(finishes: Finishes, decision: Decision) {
  const { color, button } = STAMPS[decision];
  const model = assemble(
    [
      post([8, 8.6, 4.6], [0, 0, 0], color, { sides: 36 }),
      post([2.8, 5.4, 4.6], [0, 4.6, 0], "#a5673f", { sides: 24 }),
      post([2.4, 2.4, 6], [0, 9.2, 0], "#a5673f", { sides: 20 }),
      ball(4.6, [0, 17.6, 0], "#c07c4c"),
    ],
    finishes,
  );
  const target = reach([19, 26, 19]);
  model.add(target);
  const { x, z } = STAMPS[decision];
  const pictures = [drawTag(button), drawTag(button, true)] as const;
  return {
    decision,
    model,
    target,
    pictures,
    tag: buildTag(pictures[0], 6.4),
    home: new Vector3(x, 0, z),
    /** Where it was when the decision fell: at home, or in the reader's hand. */
    from: new Vector3(x, 0, z),
    lift: 0,
  };
}
type Stamp = ReturnType<typeof buildStamp>;

export function buildVerify(supplies: Supplies): Station {
  const { finishes, photos, onAct } = supplies;
  const group = new Group();
  const papers = SUBJECTS.map((type, index) =>
    drawPaper(photos[index]!, BARRIER_TYPE_LABELS[type]),
  );
  const lenses = papers.map((paper) => paper.clone());
  const marks = { verified: drawMark("verified"), rejected: drawMark("rejected") };
  const board = buildBoard(finishes);
  const paperReach = reach([PAPER.wide, PAPER.tall, 1]);
  paperReach.position.set(0, PAPER_UP - PAPER.tall / 2, 1);
  board.add(paperReach);
  // Two reports take turns: one on the board, and one on its way to the box.
  const leaves = [0, 1].map(() => {
    const leaf = new Group();
    const sheet = flat(papers[0]!, PAPER.wide, PAPER.tall);
    // Drawn before the mark, whichever of the two is nearer.
    sheet.material.transparent = false;
    const mark = flat(marks.verified, 19, 19);
    leaf.add(sheet, mark);
    return { leaf, sheet, mark };
  });
  const { glass, lens } = buildGlass(supplies, lenses[0]!);
  const stamps = DECISIONS.map((decision) => buildStamp(finishes, decision));
  const splash = buildRing(GREEN);
  group.add(
    board,
    buildArchive(finishes),
    glass,
    splash.ring,
    ...leaves.map(({ leaf }) => leaf),
    ...stamps.flatMap(({ model, tag }) => [model, tag.sprite]),
  );

  let log: readonly Decision[] = [];
  /** Seconds since the last decision, and since the report on the board came. */
  let decided = Infinity;
  let shown = 0;
  let hovered: Decision | null = null;
  let held: { readonly stamp: Stamp; isMoved: boolean } | null = null;
  /** Where the pointer is on the paper. */
  let sight: { readonly x: number; readonly y: number } | null = null;
  const mark = { x: MARK_AT.x as number, y: MARK_AT.y as number };
  const look = { x: REST.x as number, y: REST.y as number };
  const [hand, pressedAt] = [new Vector3(), new Vector3()];
  const inFront = new Plane(new Vector3(0, 0, 1), -18);
  const place = new Vector3();

  /** A place on the paper, lifted off it, as a place in the station. */
  const onPaper = (x: number, y: number, lift: number) =>
    board.localToWorld(place.set(x, PAPER_UP + y, 1.4 + lift)).sub(group.position);

  function playLeaves(up: number): void {
    const [now, last] = [leaves[log.length % 2]!, leaves[(log.length + 1) % 2]!];
    const isBusy = decided < LEAVES_S.gone;
    const comes = isBusy ? popped(decided, NEXT_S, 0.5) : 1;
    now.leaf.position.copy(onPaper(0, 0, 0));
    now.leaf.quaternion.copy(board.quaternion);
    now.leaf.scale.setScalar(Math.max(0.001, up * comes));
    now.leaf.visible = !isBusy || decided > NEXT_S;
    now.sheet.material.map = papers[log.length % papers.length]!;
    now.mark.visible = false;
    last.leaf.visible = isBusy;
    if (!isBusy) return;
    const share = MathUtils.smootherstep(decided, LEAVES_S.from, LEAVES_S.to);
    const drop = during(decided, LEAVES_S.to, LEAVES_S.gone);
    last.sheet.material.map = papers[(log.length - 1) % papers.length]!;
    last.mark.material.map = marks[log.at(-1)!];
    last.mark.visible = decided > HIT_S;
    last.mark.position.set(mark.x, mark.y, 0.3);
    last.leaf.position.copy(onPaper(0, 0, 0.2)).lerp(place.set(BOX.x, BOX.top + 19, BOX.z), share);
    last.leaf.position.y += Math.sin(share * Math.PI) * 16 - drop ** 2 * 38;
    last.leaf.rotation.set(
      BOARD.lean * (1 - share),
      BOARD.turn * (1 - share),
      Math.sin(share * Math.PI) * -0.25,
    );
    last.leaf.scale.setScalar(1 - share * 0.32);
  }

  function playGlass(seconds: number, time: number): void {
    const isBusy = decided < NEXT_S + 0.3 || held !== null;
    shown = isBusy ? 0 : shown + seconds;
    // It goes over every new report by itself. The reader can take it over at any time.
    const sweep = during(Math.min(shown, time - 0.8), 0, SWEEP_S);
    const round = sweep * Math.PI * 2;
    const goal = isBusy
      ? { x: -PAPER.wide / 2 - 9, y: -14 }
      : (sight ??
        (sweep < 1
          ? { x: REST.x + Math.sin(round) * 9 + sweep * 2, y: 10 - Math.cos(round) * 7 - sweep * 8 }
          : REST));
    look.x = MathUtils.damp(look.x, goal.x, sight ? 20 : 7, seconds);
    look.y = MathUtils.damp(look.y, goal.y, sight ? 20 : 7, seconds);
    const map = lenses[log.length % lenses.length]!;
    lens.material.map = map;
    // Beside the paper there is nothing to magnify, so one looks through it.
    lens.material.opacity = 1 - MathUtils.smoothstep(Math.abs(look.x), 20, 27);
    const part = (GLASS.radius * 2) / GLASS.power;
    map.repeat.set(part / PAPER.wide, part / PAPER.tall);
    map.offset.set(0.5 + (look.x - part / 2) / PAPER.wide, 0.5 + (look.y - part / 2) / PAPER.tall);
    glass.position.copy(onPaper(look.x, look.y, 0)).addScaledVector(TO_READER, GLASS.away);
    glass.quaternion.copy(board.quaternion);
    glass.scale.setScalar(popped(time, 0.8));
  }

  function playStamp(stamp: Stamp, seconds: number, time: number, up: number): void {
    const { model, tag, home, from, decision, pictures } = stamp;
    const isLast = log.at(-1) === decision && decided < HOME_S.to;
    const isHeld = held?.stamp === stamp;
    const isHovered = hovered === decision && !held;
    stamp.lift = MathUtils.damp(stamp.lift, isHovered ? 3 : 0, 14, seconds);
    const go = isLast ? MathUtils.smootherstep(decided, 0, HIT_S) : 0;
    const back = isLast ? MathUtils.smootherstep(decided, HOME_S.from, HOME_S.to) : 1;
    let share = isLast ? go - back : 0;
    if (isLast) {
      const over = onPaper(mark.x, mark.y, 0.4);
      if (back > 0) model.position.lerpVectors(over, home, back);
      else model.position.lerpVectors(from, over, go);
      model.position.y += Math.sin((back > 0 ? back : go) * Math.PI) * 10;
    } else if (isHeld) {
      model.position.lerp(hand, 1 - Math.exp(-seconds * 26));
      share = sight ? 1 : 0.35;
    } else {
      model.position.lerp(home, 1 - Math.exp(-seconds * 12));
    }
    model.position.y = Math.max(model.position.y, stamp.lift);
    const tilt = share * (Math.PI / 2 + BOARD.lean);
    model.rotation.x = isLast ? tilt : MathUtils.damp(model.rotation.x, tilt, 18, seconds);
    model.scale.setScalar(popped(time, decision === "verified" ? 0.9 : 1.05) * Math.min(1, up));
    tag.sprite.position.set(home.x, 3, home.z + 11);
    tag.show(
      isLast || isHeld ? 0 : popped(time, 1.5) * (1 + stamp.lift * 0.05),
      pictures[isHovered ? 1 : 0],
    );
  }

  return {
    group,
    pictures: [...papers, ...lenses, ...Object.values(marks), ...stamps.flatMap((s) => s.pictures)],
    show(story, isSudden) {
      if (story.log.length > log.length && !isSudden) {
        decided = 0;
        const stamp = stamps.find(({ decision }) => decision === story.log.at(-1))!;
        stamp.from.copy(stamp.model.position);
        const isCarried = held?.stamp === stamp && sight;
        Object.assign(mark, isCarried ? withinPaper(sight!) : MARK_AT);
        splash.ring.material.color.set(STAMPS[stamp.decision].color);
      }
      log = story.log;
      if (isSudden) decided = Infinity;
    },
    play(seconds, time) {
      decided += seconds;
      const up = popped(time, 0.35, 0.8);
      const kick = Math.sin(during(decided, HIT_S, HIT_S + 0.25) * Math.PI);
      board.scale.setScalar(up);
      board.rotation.set(BOARD.lean - kick * 0.05, BOARD.turn + (1 - Math.min(1, up)) * 2, 0);
      board.updateWorldMatrix(true, false);
      playLeaves(up);
      playGlass(seconds, time);
      stamps.forEach((stamp) => playStamp(stamp, seconds, time, up));
      splash.ring.position.copy(onPaper(mark.x, mark.y, 1));
      splash.ring.quaternion.copy(board.quaternion);
      splash.spread(decided - HIT_S, 10);
    },
    point(ray) {
      const hit = spotOn(ray, paperReach);
      if (hit) {
        const { x, y } = board.worldToLocal(hit);
        sight = { x, y: y - PAPER_UP };
      } else sight = null;
      if (held && ray) {
        ray.ray.intersectPlane(inFront, hand);
        held.isMoved ||= hand.distanceTo(pressedAt) > CLICK_REACH;
        // Over the paper it is held close to it, and elsewhere by its handle.
        if (sight) hand.copy(onPaper(sight.x, sight.y, 6));
        else hand.sub(group.position).setY(Math.max(0, hand.y - 10));
        return "grabbing";
      }
      hovered = stamps.find(({ target }) => isOn(ray, target))?.decision ?? null;
      if (hovered) return "grab";
      return sight ? "none" : "";
    },
    press(ray) {
      const stamp = stamps.find(({ target }) => isOn(ray, target));
      if (!stamp) return;
      held = { stamp, isMoved: false };
      ray.ray.intersectPlane(inFront, pressedAt);
      hand.copy(stamp.home).setY(CLICK_REACH);
    },
    release() {
      // `held` tells the answer below where the stamp comes from, so it is let go last.
      if (held && (sight || !held.isMoved))
        onAct({ kind: "decide", decision: held.stamp.decision });
      held = null;
    },
    cancel() {
      held = null;
    },
  };
}

const withinPaper = ({ x, y }: { readonly x: number; readonly y: number }) => ({
  x: MathUtils.clamp(x, -11, 11),
  y: MathUtils.clamp(y, -18, 18),
});
