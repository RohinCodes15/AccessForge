import { Group, MathUtils, type Texture } from "three";
import type { Act, Examples } from "@/components/about/promise-state";
import {
  DARK,
  during,
  flat,
  FONT,
  INK,
  isOn,
  popped,
  reach,
  type Kit,
  type Station,
} from "./step-models";
import { assemble, box, drawnTexture, post, type Finishes } from "./street-kit";

// The third promise: three street signs. Each says the same in its shape, its icon, its word and
// its color, so nothing is lost when the page takes the color away.

const PX = 512;
const MIDDLE = PX / 2;
type Pen = CanvasRenderingContext2D;
type Sign = {
  readonly word: string;
  readonly color: string;
  readonly x: number;
  readonly outline: (pen: Pen, inset: number) => void;
  readonly icon: (pen: Pen) => void;
  readonly isDashed?: boolean;
};

const line = (pen: Pen, places: readonly (readonly [number, number])[]) => {
  pen.beginPath();
  places.forEach(([x, y], index) => (index ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.stroke();
};
const SIGNS: readonly Sign[] = [
  {
    word: "Verified",
    color: "#3fbf87",
    x: -20,
    outline: (pen, inset) => pen.arc(MIDDLE, MIDDLE, 250 - inset, 0, Math.PI * 2),
    icon: (pen) =>
      line(pen, [
        [152, 268],
        [226, 342],
        [364, 180],
      ]),
  },
  {
    word: "Pending",
    color: "#f0b94a",
    x: 13,
    outline: (pen, inset) => {
      const reachOut = 252 - inset * 1.3;
      pen.moveTo(MIDDLE, MIDDLE - reachOut);
      pen.lineTo(MIDDLE + reachOut, MIDDLE);
      pen.lineTo(MIDDLE, MIDDLE + reachOut);
      pen.lineTo(MIDDLE - reachOut, MIDDLE);
      pen.closePath();
    },
    icon: (pen) => {
      pen.beginPath();
      pen.arc(MIDDLE, MIDDLE, 92, 0, Math.PI * 2);
      pen.stroke();
      line(pen, [
        [MIDDLE, 200],
        [MIDDLE, 260],
        [298, 282],
      ]);
    },
  },
  {
    word: "Modeled",
    color: "#b9a5f5",
    x: 46,
    outline: (pen, inset) =>
      pen.roundRect(36 + inset, 36 + inset, 440 - inset * 2, 440 - inset * 2, 56 - inset / 2),
    isDashed: true,
    // A set square and the line it drew.
    icon: (pen) => {
      pen.beginPath();
      pen.moveTo(170, 330);
      pen.lineTo(170, 160);
      pen.lineTo(340, 330);
      pen.closePath();
      pen.stroke();
      line(pen, [
        [150, 376],
        [362, 376],
      ]);
    },
  },
];
const FACE = { size: 29, y: 39 } as const;
const PLATE = { wide: 30, tall: 9.4, y: 12 } as const;
const SPIN_S = 0.9;
const APART_S = 0.12;

function drawFace({ color, outline, icon, isDashed }: Sign, isFront: boolean): Texture {
  return drawnTexture(PX, PX, (pen) => {
    pen.beginPath();
    outline(pen, 0);
    pen.fillStyle = isFront ? INK : "#6f8589";
    pen.fill();
    pen.beginPath();
    outline(pen, 22);
    pen.fillStyle = isFront ? color : "#4a6470";
    pen.fill();
    if (!isFront) return;
    pen.lineCap = "round";
    pen.lineJoin = "round";
    pen.strokeStyle = DARK;
    if (isDashed) {
      pen.lineWidth = 12;
      pen.setLineDash([34, 30]);
      pen.beginPath();
      outline(pen, 46);
      pen.stroke();
      pen.setLineDash([]);
    }
    pen.lineWidth = 34;
    icon(pen);
  });
}

function buildSign(finishes: Finishes, sign: Sign) {
  const word = drawnTexture(PLATE.wide * 16, PLATE.tall * 16, (pen) => {
    pen.fillStyle = DARK;
    pen.font = `800 88px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(sign.word, PLATE.wide * 8, PLATE.tall * 8 + 5);
  });
  const [front, back] = [true, false].map((isFront) =>
    flat(drawFace(sign, isFront), FACE.size, FACE.size),
  ) as [ReturnType<typeof flat>, ReturnType<typeof flat>];
  front.position.z = 1.4;
  back.position.z = -1.4;
  back.rotation.y = Math.PI;
  const face = new Group();
  // Between the two sides, so that the sign has an edge when it turns.
  const core = assemble(
    [box([3, FACE.size - 6, 2.4], [0, 3 - FACE.size / 2, 0], "#a3b3b3")],
    finishes,
  );
  const target = reach([FACE.size, FACE.size + 34, 6]);
  target.position.y = -FACE.size / 2 - 32;
  face.add(core, front, back);
  face.position.y = FACE.y;
  const plate = assemble(
    [box([PLATE.wide, PLATE.tall, 1.2], [0, 0, 0], INK, { bevel: 0.6 })],
    finishes,
  );
  const text = flat(word, PLATE.wide, PLATE.tall);
  text.position.set(0, PLATE.tall / 2, 0.75);
  plate.add(text);
  plate.position.set(0, PLATE.y, 1.6);
  const model = assemble(
    [
      post([0.9, 0.9, 40], [0, 0, 0], "#8fa3a6", { sides: 12, finish: "metal" }),
      post([3.4, 4, 1.6], [0, 0, 0], "#31454d", { sides: 20 }),
    ],
    finishes,
  );
  model.add(face, plate);
  model.position.set(sign.x, 0, 4);
  const holder = new Group();
  holder.add(model, target);
  target.position.set(sign.x, 0, 4);
  return { holder, model, face, plate, target, hover: 0 };
}

export function buildSigns({ finishes }: Kit, onAct: (act: Act) => void): Station<Examples> {
  const group = new Group();
  const signs = SIGNS.map((sign) => buildSign(finishes, sign));
  group.add(...signs.map(({ holder }) => holder));
  let isGrey = false;
  let turned = 60;
  let hovered: number | null = null;
  return {
    group,
    pictures: [],
    show(examples, isSudden) {
      if (examples.isGrey !== isGrey) turned = isSudden ? 60 : 0;
      isGrey = examples.isGrey;
    },
    play(seconds, time) {
      turned += seconds;
      signs.forEach((sign, index) => {
        const { model, face, plate } = sign;
        const from = 0.35 + index * 0.16;
        const up = popped(time, from, 0.75);
        sign.hover = MathUtils.damp(sign.hover, hovered === index ? 1 : 0, 10, seconds);
        model.scale.setScalar(up * (1 + sign.hover * 0.05));
        // Each comes round once when it arrives, and once more whenever the color goes or returns.
        const arrives = 1 - (1 - during(time, from, from + 1)) ** 3;
        const share = during(turned, index * APART_S, index * APART_S + SPIN_S);
        const spin = 1 - (1 - share) ** 3;
        face.rotation.y = (arrives + spin) * Math.PI * 2 + sign.hover * 0.35;
        // The word underneath swings a little after it.
        const swing = during(turned, index * APART_S, index * APART_S + 1.6);
        plate.rotation.z = Math.sin(swing * Math.PI * 5) * 0.12 * (1 - swing);
      });
    },
    point(sight) {
      const index = signs.findIndex(({ target }) => isOn(sight, target));
      hovered = index < 0 ? null : index;
      return hovered === null ? "" : "pointer";
    },
    press() {},
    release() {
      if (hovered !== null) onAct({ kind: "grey", isOn: !isGrey });
    },
    cancel() {
      hovered = null;
    },
  };
}
