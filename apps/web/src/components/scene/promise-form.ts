import { CanvasTexture, Group, MathUtils } from "three";
import type { Act, Examples } from "@/components/about/promise-state";
import {
  buildRing,
  buildTag,
  CORAL,
  DARK,
  drawTag,
  during,
  flat,
  FONT,
  GREEN,
  INK,
  isOn,
  popped,
  reach,
  type Kit,
  type Station,
} from "./step-models";
import { assemble, bar, box, drawnTexture, post, type Finishes } from "./street-kit";

// The fifth promise: a form that writes out what is wrong, and a speaker that says it aloud.

const BOARD = { wide: 54, tall: 42, x: 1, y: 9, z: -2, lean: -0.12, px: 16 } as const;
const [WIDE, TALL] = [BOARD.wide * BOARD.px, BOARD.tall * BOARD.px];
const ERROR = "Describe the barrier.";
const FINE = "No errors.";
/** Letters of the message that appear each second, and when they start. */
const WRITES = { perSecond: 34, from: 0.3 } as const;
const SPEAKS = { from: 0.75, apart: 0.34, rings: 4 } as const;
const SPEAKER = { x: 46, z: 10 } as const;
const LONGEST = 24;

type Shown = Pick<Examples, "text" | "result"> & { readonly letters: number };

function drawForm(pen: CanvasRenderingContext2D, { text, result, letters }: Shown): void {
  const isWrong = result === "error";
  pen.fillStyle = "#f6f8f5";
  pen.fillRect(0, 0, WIDE, TALL);
  pen.textBaseline = "middle";
  pen.fillStyle = DARK;
  pen.font = `800 62px ${FONT}`;
  pen.fillText("What is in the way?", 56, 86);
  pen.beginPath();
  pen.roundRect(56, 142, WIDE - 112, 148, 26);
  pen.fillStyle = isWrong ? "#fff1ec" : "#ffffff";
  pen.fill();
  pen.lineWidth = isWrong ? 12 : 6;
  pen.strokeStyle = isWrong ? "#b3321f" : "#6f8589";
  pen.stroke();
  pen.fillStyle = DARK;
  pen.font = `600 54px ${FONT}`;
  // The end of a long text, as in a field that scrolls.
  pen.fillText(text.length > LONGEST ? `…${text.slice(1 - LONGEST)}` : text, 92, 220);
  if (!text) pen.fillRect(92, 180, 5, 74);
  if (result === "none") return;
  const color = isWrong ? "#b3321f" : "#17694a";
  pen.fillStyle = color;
  pen.beginPath();
  pen.arc(92, 372, 34, 0, Math.PI * 2);
  pen.fill();
  pen.strokeStyle = "#ffffff";
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.lineWidth = 9;
  pen.beginPath();
  if (isWrong) {
    pen.moveTo(92, 354);
    pen.lineTo(92, 374);
    pen.moveTo(92, 390);
    pen.lineTo(92, 390.5);
  } else {
    pen.moveTo(77, 373);
    pen.lineTo(88, 385);
    pen.lineTo(108, 360);
  }
  pen.stroke();
  pen.font = `800 58px ${FONT}`;
  pen.fillText((isWrong ? ERROR : FINE).slice(0, letters), 146, 375);
}

function buildSpeaker(finishes: Finishes): Group {
  const lying = { turn: [Math.PI / 2, 0, 0], sides: 36 } as const;
  const speaker = assemble(
    [
      box([19, 27, 14], [0, 0, 0], "#2f5563", { bevel: 1.6 }),
      post([7.4, 7.4, 1], [0, 10, 7.2], "#a3b3b3", { ...lying, finish: "metal" }),
      post([2.6, 2.6, 0.8], [0, 21.5, 7.2], "#a3b3b3", { ...lying, finish: "metal" }),
      post([1.8, 1.8, 1], [0, 21.5, 7.3], "#0a1419", lying),
    ],
    finishes,
  );
  return speaker;
}

export function buildForm({ finishes }: Kit, onAct: (act: Act) => void): Station<Examples> {
  const group = new Group();
  const board = assemble(
    [
      box([BOARD.wide + 5, BOARD.tall + 5, 2.4], [0, 0, 0], "#2b3f48", { bevel: 1.2 }),
      bar([-20, 40, -1], [-24, -BOARD.y, -16], 1.8, "#31454d"),
      bar([20, 40, -1], [24, -BOARD.y, -16], 1.8, "#31454d"),
      ...[-22, 22].map((x) =>
        box([3, BOARD.y + 1, 3], [x, -BOARD.y, 0], "#31454d", { bevel: 0.6 }),
      ),
    ],
    finishes,
  );
  const screen: CanvasTexture = drawnTexture(WIDE, TALL, (pen) =>
    drawForm(pen, { text: "", result: "none", letters: 0 }),
  );
  const pen = (screen.image as HTMLCanvasElement).getContext("2d")!;
  const page = flat(screen, BOARD.wide, BOARD.tall);
  page.position.set(0, BOARD.tall / 2 + 2.5, 1.35);
  // The button stands out of the page, and goes in when it is pressed.
  const send = assemble([box([19, 8.4, 3], [0, -4.2, 0], "#74e0ab", { bevel: 1.2 })], finishes);
  const word = flat(
    drawnTexture(304, 134, (ink) => {
      ink.fillStyle = "#06251a";
      ink.font = `800 74px ${FONT}`;
      ink.textAlign = "center";
      ink.textBaseline = "middle";
      ink.fillText("Send", 152, 71);
    }),
    19,
    8.4,
  );
  word.position.z = 1.6;
  const target = reach([22, 12, 8]);
  target.position.y = -6;
  send.add(word, target);
  board.add(page, send);
  const speaker = buildSpeaker(finishes);
  const cone = assemble(
    [post([5.6, 2, 1.6], [0, 0, 0], "#142229", { turn: [Math.PI / 2, 0, 0], sides: 36 })],
    finishes,
  );
  cone.position.set(0, 10, 7.2);
  speaker.add(cone);
  const waves = Array.from({ length: SPEAKS.rings }, () => buildRing(INK));
  waves.forEach(({ ring }) => ring.position.set(SPEAKER.x - 1, 10, SPEAKER.z + 11));
  const words = { error: drawTag(ERROR, true), fine: drawTag(FINE, true) };
  const tag = buildTag(words.error, 4.8);
  group.add(board, speaker, tag.sprite, ...waves.map(({ ring }) => ring));

  let state: Examples | null = null;
  /** Seconds since the form was last sent. */
  let sent = 60;
  let hover = 0;
  let isHovered = false;
  let drawn = "";

  function write(): void {
    if (!state) return;
    const { text, result } = state;
    const all = (result === "error" ? ERROR : FINE).length;
    const letters = Math.round(MathUtils.clamp((sent - WRITES.from) * WRITES.perSecond, 0, all));
    const next = JSON.stringify([text, result, letters]);
    if (next === drawn) return;
    drawn = next;
    drawForm(pen, { text, result, letters });
    screen.needsUpdate = true;
  }

  return {
    group,
    pictures: Object.values(words),
    show(examples, isSudden) {
      if (state && examples.sends > state.sends) sent = 0;
      if (isSudden) sent = 60;
      state = examples;
    },
    play(seconds, time) {
      sent += seconds;
      write();
      const isWrong = state?.result === "error";
      const up = popped(time, 0.3, 0.8);
      const shake = isWrong ? Math.sin(during(sent, 0.12, 0.7) * Math.PI * 6) : 0;
      board.scale.setScalar(up);
      board.position.set(
        BOARD.x + shake * 1.6 * (1 - during(sent, 0.12, 0.7)),
        BOARD.y * up,
        BOARD.z,
      );
      board.rotation.set(BOARD.lean, 0.08 - (1 - Math.min(1, up)) * 2, shake * 0.012);
      hover = MathUtils.damp(hover, isHovered ? 1 : 0, 14, seconds);
      const press = Math.sin(during(sent, 0, 0.26) * Math.PI);
      send.position.set(-BOARD.wide / 2 + 13, 9.6, 2.6 + hover - press * 2);
      speaker.scale.setScalar(popped(time, 0.6));
      speaker.position.set(SPEAKER.x, 0, SPEAKER.z);
      speaker.rotation.y = -0.18;
      const isHeard = Boolean(state && state.result !== "none");
      const beat = isHeard ? during(sent, SPEAKS.from, SPEAKS.from + 1.5) : 0;
      cone.scale.setScalar(1 + Math.sin(beat * Math.PI * 9) * 0.12 * (1 - beat));
      waves.forEach((wave, index) => {
        wave.ring.material.color.set(isWrong ? CORAL : GREEN);
        wave.spread(isHeard ? sent - SPEAKS.from - index * SPEAKS.apart : 9, 11);
      });
      tag.sprite.position.set(SPEAKER.x + 1, 33, SPEAKER.z + 4);
      tag.show(isHeard ? popped(sent, SPEAKS.from) : 0, isWrong ? words.error : words.fine);
    },
    point(sight) {
      isHovered = isOn(sight, target);
      return isHovered ? "pointer" : "";
    },
    press() {},
    release() {
      if (isHovered) onAct({ kind: "send" });
    },
    cancel() {
      isHovered = false;
    },
  };
}
