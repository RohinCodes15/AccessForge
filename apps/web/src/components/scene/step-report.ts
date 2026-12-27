import {
  AdditiveBlending,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Sprite,
  SpriteMaterial,
  Vector3,
} from "three";
import {
  buildRing,
  buildTag,
  CORAL,
  drawTag,
  during,
  falling,
  flat,
  GOLD,
  INK,
  isOn,
  LANDS_AT,
  popped,
  reach,
  spotOn,
  type Station,
  type Supplies,
} from "./step-models";
import {
  assemble,
  ball,
  bar,
  box,
  drawnTexture,
  lump,
  post,
  type Finishes,
  type Part,
} from "./street-kit";

// The first station: a phone whose shutter works, and a map for the pins.

const SCREEN = { wide: 26.6, tall: 38, y: 6.6 } as const;
const PHONE_AT = { x: -14, y: 36, z: 2 } as const;
/** The side of one photo in the strip that runs past the camera, in pixels. */
const PHOTO_PX = 512;
/** How far the camera can look to either side, as a share of a photo. */
const GLANCE = 0.13;
export const MAP = { x: 33, z: 12, size: 48, top: 3, turn: -0.2 } as const;
/** The streets of the map, each from one end to the other. Barriers are found along them. */
const STREETS = [
  { left: -21, right: 21, back: 4, front: 4 },
  { left: -5, right: -5, back: -21, front: 21 },
  { left: 14, right: 14, back: -21, front: 4 },
] as const;
/** Where pins land when nobody says otherwise, on the map. */
export const PLACES = [
  { x: -5, z: 4 },
  { x: 14, z: 4 },
  { x: -5, z: -15 },
] as const;
const HOVER = 17;
const CARRIED = 9;
const DROP_S = 0.75;
/** From the flash to the pin on its way, and until it waits over the map. */
const LEAP = { from: 0.35, to: 1.05 } as const;

function buildPhone({ finishes, spot, photos }: Supplies) {
  const lying = { turn: [Math.PI / 2, 0, 0], sides: 36 } as const;
  const phone = assemble(
    [
      box([31, 58, 3.6], [0, -29, 0], "#2b3f48", { bevel: 1.7, finish: "metal" }),
      box([28.6, 55.6, 0.6], [0, -27.8, 1.6], "#0a1419", { bevel: 0.3 }),
      post([5, 5, 0.3], [0, -21.4, 1.9], "#8fa3a6", lying),
      post([4.3, 4.3, 0.34], [0, -21.4, 1.9], "#0a1419", lying),
      // The camera of the screen side, and the two buttons on the edge.
      post([0.7, 0.7, 0.3], [0, 26.6, 2], "#31454d", lying),
      box([0.8, 6, 1.4], [15.6, 8, 0], "#4a6470", { finish: "metal" }),
      box([0.8, 6, 1.4], [15.6, 0, 0], "#4a6470", { finish: "metal" }),
    ],
    finishes,
  );
  const strip = drawnTexture(PHOTO_PX * photos.length, PHOTO_PX, (pen) =>
    photos.forEach((photo, index) => pen.drawImage(photo, index * PHOTO_PX, 0, PHOTO_PX, PHOTO_PX)),
  );
  strip.wrapS = RepeatWrapping;
  const screen = flat(strip, SCREEN.wide, SCREEN.tall);
  screen.position.set(0, SCREEN.y, 2.3);
  const shutter = assemble([post([3.7, 3.7, 0.9], [0, 0, 0], INK, lying)], finishes);
  const halo = buildRing(GOLD);
  halo.ring.position.set(0, -21.4, 2.8);
  const aim = assemble(
    [-1, 1].flatMap((x) =>
      [-1, 1].flatMap((y): readonly Part[] => [
        bar([x * 9, y * 7, 0], [x * 9, y * 3.4, 0], 0.9, GOLD, { finish: "glow" }),
        bar([x * 9, y * 7, 0], [x * 5, y * 7, 0], 0.9, GOLD, { finish: "glow" }),
      ]),
    ),
    finishes,
  );
  const flash = new Mesh(
    new PlaneGeometry(SCREEN.wide, SCREEN.tall),
    new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, toneMapped: false }),
  );
  flash.position.set(0, SCREEN.y, 3.4);
  const flare = new Sprite(
    new SpriteMaterial({
      map: spot,
      color: "#fff3d6",
      blending: AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  flare.position.set(0, SCREEN.y, 8);
  phone.add(screen, shutter, halo.ring, aim, flash, flare);
  return {
    phone,
    /**
     * `subject` counts the photos that have gone by, `x` and `y` are where the reader looks from -1
     * to 1, and `flashed` is how long ago the last photo was taken.
     */
    play(subject: number, x: number, y: number, flashed: number, press: number, time: number) {
      const punch = 1 - 0.06 * (1 - during(flashed, 0, 0.5)) ** 2;
      const wide = (SCREEN.wide / SCREEN.tall / photos.length) * punch;
      strip.repeat.set(wide, punch);
      strip.offset.set(
        (subject + 0.5 + x * GLANCE) / photos.length - wide / 2,
        (1 - punch) * (0.5 + y * 0.3),
      );
      const shut = 1 - during(flashed, 0, 0.35);
      aim.position.set(x * 2.6, 1.6 + y * 3, 3);
      aim.scale.setScalar(popped(time, 0.9) * (1 - 0.16 * shut));
      shutter.position.set(0, -21.4, 2.1 - 1.1 * Math.max(press, shut));
      flash.material.opacity = (1 - during(flashed, 0, 0.45)) ** 2;
      flare.material.opacity = 0.8 * (1 - during(flashed, 0, 0.6)) ** 2;
      flare.scale.setScalar(50 + 70 * during(flashed, 0, 0.6));
      flare.visible = flashed < 0.6;
      // Three rings run out from the shutter, so that it is found.
      halo.spread(time > 1.4 && time < 4.4 && flashed === Infinity ? (time - 1.4) % 1 : 9, 5);
    },
  };
}

export function buildMap(finishes: Finishes): Group {
  const road = "#dfe8e4";
  const house = (x: number, z: number, w: number, h: number, d: number, color: string) =>
    box([w, h, d], [x, MAP.top, z], color, { bevel: 0.5 });
  return assemble(
    [
      box([MAP.size, MAP.top, MAP.size], [0, 0, 0], "#1d4653", { bevel: 1 }),
      box([MAP.size + 0.4, 0.4, 6], [0, MAP.top - 0.1, 4], road),
      box([6, 0.4, MAP.size + 0.4], [-5, MAP.top - 0.1, 0], road),
      box([4, 0.4, 21.6], [14, MAP.top - 0.1, -10.4], road),
      house(-16, -14, 10, 9, 9, "#c0502f"),
      house(-16, -4.6, 9, 5, 5, "#c98f4e"),
      house(4.6, -14, 8, 7, 12, "#7a4b6d"),
      house(4.6, -3.6, 8, 4, 4, "#5b7f8e"),
      house(20, -13, 5, 11, 12, "#5b7f8e"),
      house(6, 16, 9, 6, 9, "#4fae9b"),
      house(18, 15, 8, 9, 10, "#c98f4e"),
      house(-16, 15.6, 13, 0.8, 13, "#3f9a73"),
      lump(3, [-18.6, 6, 13], "#4a9b6a", 2),
      lump(2.4, [-13, 5.6, 18], "#38885f", 5),
    ],
    finishes,
  );
}

export const buildPin = (finishes: Finishes): Group =>
  assemble(
    [
      post([6, 0.3, 12], [0, 0, 0], CORAL, { sides: 28 }),
      ball(6.6, [0, 14.4, 0], CORAL),
      ball(3.2, [0, 15.4, 4.4], INK),
    ],
    finishes,
  );

function onStreet(x: number, z: number) {
  const places = STREETS.map(({ left, right, back, front }) => ({
    x: MathUtils.clamp(x, left, right),
    z: MathUtils.clamp(z, back, front),
  }));
  const far = (place: { readonly x: number; readonly z: number }) =>
    Math.hypot(place.x - x, place.z - z);
  return places.toSorted((a, b) => far(a) - far(b))[0]!;
}

type Pin = {
  readonly group: Group;
  readonly place: { x: number; z: number };
  /** Seconds since the photo it belongs to, and since it was let go. */
  leapt: number;
  dropped: number;
  lift: number;
};

export function buildReport(supplies: Supplies): Station {
  const { finishes, photos: scenes, onAct } = supplies;
  const group = new Group();
  const { phone, play: playPhone } = buildPhone(supplies);
  const map = buildMap(finishes);
  const pins = scenes.map((_, index): Pin => {
    return {
      group: buildPin(finishes),
      place: { ...PLACES[index]! },
      leapt: 0,
      dropped: 0,
      lift: 0,
    };
  });
  const landing = buildRing(CORAL);
  landing.ring.rotation.x = -Math.PI / 2;
  const [phoneReach, mapReach] = [
    reach([33, 60, 6]),
    reach([MAP.size + 4, MAP.top + 1, MAP.size + 4]),
  ];
  phoneReach.position.y = -30;
  phone.add(phoneReach);
  map.add(mapReach);
  const texts = { shutter: drawTag("Press", true), drop: drawTag("Drop the pin", true) };
  const hint = buildTag(texts.shutter, 7.4);
  group.add(phone, map, ...pins.map((pin) => pin.group), landing.ring, hint.sprite);

  let photos = 0;
  let isPinned = false;
  let subject = 0;
  let flashed = Infinity;
  const look = { x: 0, y: 0, atX: 0, atY: 0 };
  let pressed = 0;
  let held: "phone" | "map" | null = null;
  let isOnPhone = false;
  const lastPin = () => pins[(photos - 1 + pins.length) % pins.length]!;
  const isWaiting = () => photos > 0 && !isPinned;
  const local = new Vector3();

  /** Moves the pin that waits or is carried along the streets, after the pointer. */
  function carry(at: Vector3) {
    map.worldToLocal(local.copy(at));
    Object.assign(lastPin().place, onStreet(local.x, local.z));
  }
  function placePin(pin: Pin, seconds: number) {
    const isLast = pin === lastPin();
    const isUp = isLast && (isWaiting() || held === "map");
    pin.leapt += seconds;
    pin.dropped += seconds;
    if (isUp) {
      pin.dropped = 0;
      pin.lift = MathUtils.damp(pin.lift, isWaiting() ? HOVER : CARRIED, 14, seconds);
    }
    const { x, z } = pin.place;
    local.set(x, 0, z);
    map.localToWorld(local);
    group.worldToLocal(local);
    const height = isUp ? pin.lift : pin.lift * falling(pin.dropped, 0, DROP_S);
    local.y = MAP.top + height;
    // Out of the phone's screen in an arc, to where it waits.
    const share = MathUtils.smootherstep(pin.leapt, LEAP.from, LEAP.to);
    const smooth = 1 - Math.exp(-seconds * (held === "map" ? 40 : 18));
    if (share < 1) {
      pin.group.position.set(
        MathUtils.lerp(PHONE_AT.x, local.x, share),
        MathUtils.lerp(PHONE_AT.y - 4, local.y, share) + Math.sin(share * Math.PI) * 14,
        MathUtils.lerp(PHONE_AT.z + 6, local.z, share),
      );
    } else {
      pin.group.position.x += (local.x - pin.group.position.x) * smooth;
      pin.group.position.z += (local.z - pin.group.position.z) * smooth;
      pin.group.position.y = local.y;
    }
    const squash =
      isUp || pin.lift < 1
        ? 0
        : Math.sin(during(pin.dropped, DROP_S * LANDS_AT, 0.5) * Math.PI) * 0.18;
    const size = MathUtils.lerp(0.3, 1, share);
    pin.group.scale.set(size * (1 + squash), size * (1 - squash), size * (1 + squash));
    if (isLast) {
      landing.ring.position.set(pin.group.position.x, MAP.top + 0.5, pin.group.position.z);
      landing.spread(isUp || pin.lift < 1 ? 9 : pin.dropped - DROP_S * LANDS_AT, 9);
    }
  }

  return {
    group,
    pictures: Object.values(texts),
    show(story, isSudden) {
      if (story.photos > photos && !isSudden) {
        flashed = 0;
        photos = story.photos;
        Object.assign(lastPin(), { leapt: 0, lift: HOVER });
      }
      photos = story.photos;
      isPinned = story.isPinned;
      if (!isSudden) return;
      subject = isPinned ? photos : Math.max(0, photos - 1);
      flashed = photos ? 60 : Infinity;
      pins.forEach((pin) => Object.assign(pin, { leapt: 60, dropped: 60, lift: 0 }));
      if (isWaiting()) lastPin().lift = HOVER;
    },
    play(seconds, time) {
      flashed += seconds;
      look.atX = MathUtils.damp(look.atX, look.x, 7, seconds);
      look.atY = MathUtils.damp(look.atY, look.y, 7, seconds);
      // The camera moves on to the next thing once the last one is on the map.
      subject = MathUtils.damp(subject, isPinned ? photos : Math.max(0, photos - 1), 5, seconds);
      pressed = MathUtils.damp(pressed, held === "phone" ? 1 : 0, 24, seconds);
      const up = popped(time, 0.35, 0.8);
      const kick = Math.sin(during(flashed, 0, 0.3) * Math.PI);
      phone.scale.setScalar(up);
      phone.position.set(
        PHONE_AT.x,
        PHONE_AT.y + Math.sin(during(time, 0.35, 1.6) * Math.PI) * 3,
        PHONE_AT.z - kick * 3 - pressed * 1.5,
      );
      phone.rotation.set(
        -0.06 - look.atY * 0.09 - kick * 0.05,
        0.12 + look.atX * 0.2 - (1 - Math.min(1, up)) * 3,
        0.06,
      );
      playPhone(subject, look.atX, look.atY, flashed, pressed, time);
      map.scale.setScalar(popped(time, 0.7));
      map.position.set(MAP.x, 0, MAP.z);
      map.rotation.y = MAP.turn - (1 - during(time, 0.7, 1.4)) * 1.4;
      map.updateWorldMatrix(true, false);
      pins.forEach((pin, index) => {
        pin.group.visible = index < photos;
        if (pin.group.visible) placePin(pin, seconds);
      });
      const waits = isWaiting() ? lastPin().leapt - LEAP.to : -1;
      if (isWaiting()) {
        const { x, y, z } = lastPin().group.position;
        hint.sprite.position.set(x, y + 27, z);
      } else hint.sprite.position.set(PHONE_AT.x + 13, PHONE_AT.y - 27, 8);
      hint.show(
        isWaiting() ? popped(waits, 0) : photos ? 0 : popped(time, 1.4),
        isWaiting() ? texts.drop : texts.shutter,
      );
    },
    point(sight) {
      const place = spotOn(sight, mapReach);
      isOnPhone = isOn(sight, phoneReach);
      if (sight) {
        const { x, y } = sight.ray.direction;
        Object.assign(look, {
          x: MathUtils.clamp((x + 0.33) * 5, -1, 1),
          y: MathUtils.clamp((y + 0.24) * 7, -1, 1),
        });
      } else Object.assign(look, { x: 0, y: 0 });
      if (place && photos && (isWaiting() || held === "map")) carry(place);
      if (held === "map") return "grabbing";
      if (place && photos) return "grab";
      return isOnPhone ? "pointer" : "";
    },
    press(sight) {
      const place = spotOn(sight, mapReach);
      if (place && photos) {
        held = "map";
        carry(place);
      } else if (isOnPhone) held = "phone";
    },
    release() {
      if (held === "phone" && isOnPhone) onAct({ kind: "photo" });
      if (held === "map" && isWaiting()) onAct({ kind: "pin" });
      held = null;
    },
    cancel() {
      held = null;
    },
  };
}
