import type { Decision } from "@/components/home/how-it-works";
import type { Texture } from "three";
import { DARK, FONT } from "./step-models";
import { drawnTexture } from "./street-kit";

// What is printed and stamped at the second station of "how it works".

/** The paper's size, and how finely it is drawn: enough for the glass to have something to show. */
export const PAPER = { wide: 42, tall: 56, px: 20 } as const;
const MARKS = {
  verified: { ink: "#17814f", word: "Verified" },
  rejected: { ink: "#c8402c", word: "Rejected" },
} as const;

export function drawPaper(photo: HTMLImageElement, label: string): Texture {
  const { wide, tall, px } = PAPER;
  return drawnTexture(wide * px, tall * px, (pen) => {
    const { width, height } = photo;
    pen.fillStyle = "#f6f8f5";
    pen.fillRect(0, 0, wide * px, tall * px);
    pen.drawImage(photo, 0, height * 0.08, width, height * 0.88, 40, 84, 760, 669);
    pen.fillStyle = DARK;
    pen.font = `800 52px ${FONT}`;
    pen.fillText(label, 40, 828);
    pen.fillStyle = "#5d7278";
    pen.font = `500 38px ${FONT}`;
    pen.fillText("Waiting for a reviewer", 40, 888);
    pen.fillStyle = "#c3cfce";
    [430, 370, 400].forEach((length, line) => {
      pen.beginPath();
      pen.roundRect(40, 930 + line * 52, length, 20, 10);
      pen.fill();
    });
  });
}

/** What the stamp leaves on the paper: a ring with a sign, and the word across it. */
export function drawMark(decision: Decision): Texture {
  const { ink, word } = MARKS[decision];
  return drawnTexture(360, 360, (pen) => {
    pen.translate(180, 180);
    pen.rotate(-0.2);
    pen.strokeStyle = ink;
    pen.fillStyle = ink;
    pen.lineCap = "round";
    pen.lineWidth = 14;
    pen.beginPath();
    pen.arc(0, 0, 160, 0, Math.PI * 2);
    pen.stroke();
    drawSign(pen, decision, 0, -46, 44, 24);
    pen.fillRect(-172, 22, 344, 84);
    pen.fillStyle = "#f6f8f5";
    pen.font = `800 62px ${FONT}`;
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    pen.fillText(word, 0, 67);
  });
}

/** A check mark or a cross, so that the two never differ by colour alone. */
function drawSign(
  pen: CanvasRenderingContext2D,
  decision: Decision,
  x: number,
  y: number,
  size: number,
  thickness: number,
) {
  pen.lineWidth = thickness;
  pen.lineCap = "round";
  pen.lineJoin = "round";
  pen.beginPath();
  if (decision === "verified") {
    pen.moveTo(x - size, y + size * 0.05);
    pen.lineTo(x - size * 0.25, y + size * 0.75);
    pen.lineTo(x + size, y - size * 0.7);
  } else {
    pen.moveTo(x - size * 0.75, y - size * 0.75);
    pen.lineTo(x + size * 0.75, y + size * 0.75);
    pen.moveTo(x + size * 0.75, y - size * 0.75);
    pen.lineTo(x - size * 0.75, y + size * 0.75);
  }
  pen.stroke();
}
