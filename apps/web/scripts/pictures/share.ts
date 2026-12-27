import { rideView } from "@/components/scene/ride-plan";
import { softSpot } from "@/components/scene/stage";
import { createFinishes } from "@/components/scene/street-kit";
import { buildRider } from "@/components/scene/street-movers";
import { buildRideStreet } from "@/components/scene/street-ride";
import { put, shoot, together } from "./studio";

// The picture that goes with a shared link: someone stopped by one curb, with the way there open
// behind it. Links show it on a ground of their own, so it has its sky painted in.

const [WIDTH, HEIGHT] = [1200, 630];
/** Just before the curb of the only barrier. */
const STOPPED_AT = 175;
const SKY = [
  [0, "#04171f"],
  [0.3, "#1a4a5c"],
  [0.5, "#d98a70"],
  [0.56, "#ffbe85"],
  [1, "#223038"],
] as const;

export async function shootShare(): Promise<HTMLCanvasElement> {
  const finishes = createFinishes();
  const street = await buildRideStreet(finishes, softSpot(), [
    { id: "curb", type: "missing_curb_ramp", at: 0.5, kind: "blocking" },
  ]);
  const { group: rider, roll } = buildRider(finishes);
  roll(0, false);
  const { from, at } = rideView(1);
  const ride = await shoot({
    width: WIDTH,
    height: HEIGHT,
    night: 0.4,
    view: {
      fieldOfView: 41,
      from: [from[0], from[1] + 1, from[2] + 6],
      at: [at[0] + 9, at[1] + 6, at[2]],
    },
    build: () => ({
      all: together(
        put(street.group, [0, 0, STOPPED_AT]),
        put(rider, [-2, -4, 0], { turn: Math.PI }),
      ),
    }),
  });
  const picture = document.createElement("canvas");
  [picture.width, picture.height] = [WIDTH, HEIGHT];
  const pen = picture.getContext("2d")!;
  const sky = pen.createLinearGradient(0, 0, 0, HEIGHT);
  SKY.forEach(([stop, color]) => sky.addColorStop(stop, color));
  pen.fillStyle = sky;
  pen.fillRect(0, 0, WIDTH, HEIGHT);
  pen.drawImage(ride, 0, 0);
  return picture;
}
