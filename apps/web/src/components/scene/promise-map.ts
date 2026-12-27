import { Group, MathUtils } from "three";
import { LISTED, type Act, type Examples } from "@/components/about/promise-state";
import {
  buildRing,
  buildTag,
  CORAL,
  drawTag,
  during,
  falling,
  isOn,
  LANDS_AT,
  popped,
  reach,
  type Kit,
  type Station,
} from "./step-models";
import { buildMap, buildPin, MAP, PLACES } from "./step-report";

// The first promise: a map whose three pins are the three rows of the list beside it.

const SIZE = 1.5;
const AT = { x: 9, z: 4, turn: -0.12 } as const;
const PINS = { lands: 0.8, apart: 0.22, falls: 70, size: 0.62 } as const;
const HOP = { seconds: 0.8, height: 11 } as const;

export function buildListedMap({ finishes }: Kit, onAct: (act: Act) => void): Station<Examples> {
  const group = new Group();
  const map = buildMap(finishes);
  const ring = buildRing(CORAL);
  ring.ring.rotation.x = -Math.PI / 2;
  const pins = LISTED.map(({ what }, index) => {
    const model = buildPin(finishes);
    const target = reach([16, 26, 16]);
    model.add(target);
    const pictures = [drawTag(String(index + 1)), drawTag(`${index + 1}  ${what}`, true)] as const;
    return { model, target, pictures, tag: buildTag(pictures[0], 6), hover: 0, hopped: 60 };
  });
  map.add(ring.ring, ...pins.flatMap(({ model, tag }) => [model, tag.sprite]));
  map.scale.setScalar(SIZE);
  group.add(map);
  let chosen: number | null = null;
  let hovered: number | null = null;

  return {
    group,
    pictures: pins.flatMap(({ pictures }) => pictures),
    show(examples, isSudden) {
      if (examples.chosen !== chosen && examples.chosen !== null && !isSudden)
        pins[examples.chosen]!.hopped = 0;
      chosen = examples.chosen;
    },
    play(seconds, time) {
      const up = popped(time, 0.3, 0.8);
      map.scale.setScalar(SIZE * up);
      map.position.set(AT.x, 0, AT.z);
      map.rotation.y = AT.turn - (1 - Math.min(1, up)) * 2;
      pins.forEach((pin, index) => {
        const { model, tag, pictures } = pin;
        const isChosen = chosen === index;
        const lands = PINS.lands + index * PINS.apart;
        const { x, z } = PLACES[index]!;
        pin.hopped += seconds;
        pin.hover = MathUtils.damp(pin.hover, hovered === index ? 1 : 0, 12, seconds);
        const share = during(pin.hopped, 0, HOP.seconds);
        const hop = Math.sin(Math.min(1, share * 2) * Math.PI) * HOP.height;
        const height = falling(time, lands) * PINS.falls + hop + pin.hover * 2;
        const squash = Math.sin(during(pin.hopped, 0.38, 0.62) * Math.PI) * 0.2;
        const size = PINS.size * (1 + pin.hover * 0.1) * (isChosen ? 1.15 : 1);
        model.visible = time > lands;
        model.position.set(x, MAP.top + height, z);
        model.scale.set(size * (1 + squash), size * (1 - squash), size * (1 + squash));
        tag.sprite.position.set(x, MAP.top + height + 20 * size, z);
        // The chosen name is never behind another pin's number.
        tag.sprite.renderOrder = isChosen ? 7 : 5;
        tag.show(popped(time, lands + 0.5), pictures[isChosen ? 1 : 0]);
      });
      const last = chosen === null ? null : pins[chosen]!;
      ring.ring.visible = false;
      if (last && chosen !== null) {
        const { x, z } = PLACES[chosen]!;
        ring.ring.position.set(x, MAP.top + 0.6, z);
        ring.spread(last.hopped - HOP.seconds * 0.5, 8);
      } else if (time > PINS.lands && time < 3) {
        // While they land, the ring follows them.
        const index = Math.min(pins.length - 1, Math.floor((time - PINS.lands) / PINS.apart));
        const { x, z } = PLACES[index]!;
        ring.ring.position.set(x, MAP.top + 0.6, z);
        ring.spread(time - PINS.lands - index * PINS.apart - 0.75 * LANDS_AT, 8);
      }
    },
    point(sight) {
      const index = pins.findIndex(({ target }) => isOn(sight, target));
      hovered = index < 0 ? null : index;
      return hovered === null ? "" : "pointer";
    },
    press() {},
    release() {
      if (hovered !== null) onAct({ kind: "choose", index: hovered });
    },
    cancel() {
      hovered = null;
    },
  };
}
