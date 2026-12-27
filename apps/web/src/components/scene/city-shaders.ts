// How the night city is lit, worked out on the graphics card. Colours are written as they appear on
// screen, already multiplied by their alpha; an alpha of 0 adds light to whatever is behind, page
// included. Toward the edge of the model roofs come down and the ground fades out, so the page's own
// evening sky shows through behind it and the city never ends in a hard line. Brick, trim, awnings
// and trees have the colours of the street models (street-homes.ts), seen from much farther away.

/** Paint and light at blue hour, shared with the maps' buildings (map-city-shaders.ts). */
export const EVENING = /* glsl */ `
  const vec3 LAMP = vec3(1.0, 0.70, 0.30);
  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  const vec3 MOON = normalize(vec3(0.36, 0.62, 0.70));
  const vec3 AFTERGLOW = normalize(vec3(-0.75, 0.2, -0.62));
  /** Paint under the evening sky, the moon and the last of the sunset. */
  vec3 inEvening(vec3 paint, vec3 facing) {
    vec3 sky = mix(vec3(0.25, 0.27, 0.31), vec3(0.40, 0.46, 0.52), facing.y * 0.5 + 0.5);
    vec3 moon = vec3(0.60, 0.58, 0.56) * max(dot(facing, MOON), 0.0);
    vec3 dusk = vec3(0.95, 0.50, 0.30) * max(dot(facing, AFTERGLOW), 0.0);
    return paint * (sky + moon + dusk);
  }
`;

const COMMON = /* glsl */ `
  precision highp float;
  ${EVENING}
  const vec3 HAZE = vec3(0.22, 0.35, 0.36);

  uniform float uClock;   // seconds since this city began to rise
  uniform float uRadius;  // metres from the middle to the edge
  uniform vec3 uEye;
  uniform vec3 uTorch;    // the pointer on the ground: x, z and strength

  /** 1 in the city, 0 at its edge. */
  float inCity(vec3 at) {
    return 1.0 - smoothstep(0.78, 1.0, length(at.xz) / uRadius);
  }
  /** How much evening air stands between the camera and a point. */
  float air(vec3 at) {
    return 0.42 * smoothstep(0.0, uRadius * 2.0, distance(uEye, at) - length(uEye) + uRadius);
  }
  /** The pool of light under the pointer. */
  float torch(vec3 at) {
    return uTorch.z * (1.0 - smoothstep(20.0, uRadius * 0.3, distance(at.xz, uTorch.xy)));
  }
  /** Lamps and windows come on from the middle of the city outward. */
  float lightsOn(float distance, float roll) {
    return smoothstep(0.0, 0.25, uClock - 1.1 - distance * 1.5 - roll * 1.1);
  }
`;

/** What the walls and roofs of both cities are made of. */
export const MASONRY = /* glsl */ `
    vec3 brick(float roll, bool isTower) {
      float pick = fract(roll * 11.0);
      if (isTower) {
        return pick < 0.30 ? vec3(0.36, 0.49, 0.55)
          : pick < 0.52 ? vec3(0.80, 0.68, 0.50)
          : pick < 0.68 ? vec3(0.55, 0.33, 0.38)
          : pick < 0.88 ? vec3(0.74, 0.32, 0.22) : vec3(0.79, 0.52, 0.26);
      }
      return pick < 0.24 ? vec3(0.72, 0.33, 0.24)
        : pick < 0.42 ? vec3(0.79, 0.56, 0.31)
        : pick < 0.58 ? vec3(0.42, 0.53, 0.58)
        : pick < 0.72 ? vec3(0.55, 0.39, 0.47)
        : pick < 0.88 ? vec3(0.78, 0.60, 0.42) : vec3(0.93, 0.88, 0.77);
    }
    vec3 roofing(float roll, bool isHipped) {
      float pick = fract(roll * 17.0);
      if (isHipped) {
        return pick < 0.45 ? vec3(0.30, 0.43, 0.49)
          : pick < 0.70 ? vec3(0.55, 0.30, 0.25) : vec3(0.25, 0.56, 0.52);
      }
      return pick < 0.16 ? vec3(0.22, 0.50, 0.38) : vec3(0.22, 0.31, 0.35);
    }
    /** 1 between the two edges, blurred by what one pixel covers. */
    float between(float at, float from, float to, float soft) {
      return smoothstep(from - soft, from + soft, at) * (1.0 - smoothstep(to - soft, to + soft, at));
    }
`;

const RISE = /* glsl */ `
  uniform float uSink;  // 0 standing, 1 gone, while one city makes way for another
  /** Passes its height a little, then settles. */
  float risen(float distance, float roll) {
    float t = clamp((uClock - distance * 1.1 - roll * 0.35) / 1.2, 0.0, 1.0);
    float back = t - 1.0;
    return (1.0 + 2.5 * back * back * back + 1.5 * back * back) * (1.0 - uSink);
  }
`;

/**
 * `detail` is windows along the wall, a number of the building's own, its base and its distance;
 * `top` is where its walls end.
 */
export const BUILDINGS = {
  vertex: /* glsl */ `
    ${COMMON}
    ${RISE}
    attribute vec4 detail;
    attribute float top;
    varying vec3 vAt;
    varying vec3 vFacing;
    varying vec4 vDetail;
    varying float vHeight;
    varying float vTop;
    void main() {
      vHeight = position.y;
      vTop = top;
      float outskirts = 1.0 - smoothstep(0.56, 0.84, length(position.xz) / uRadius);
      vAt = vec3(position.x, position.y * risen(detail.w, detail.y) * outskirts, position.z);
      vFacing = normal;
      vDetail = detail;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
    }
  `,
  fragment: /* glsl */ `
    ${COMMON}
    varying vec3 vAt;
    varying vec3 vFacing;
    varying vec4 vDetail;
    varying float vHeight;
    varying float vTop;
    const vec3 GLASS = vec3(0.055, 0.155, 0.205);
    const float STOREY = 4.6;
    const float CORNICE = 2.4;
    /** Taller than this, a building is a tower of stone and slate, without shops. */
    const float TOWER = 62.0;

    ${MASONRY}
    void main() {
      float roll = vDetail.y;
      float tall = vTop - vDetail.z;
      bool isTower = tall > TOWER;
      const vec3 trim = vec3(0.95, 0.84, 0.66);
      vec3 color;
      if (vFacing.y > 0.2) {
        color = inEvening(roofing(roll, vFacing.y < 0.98), vFacing);
      } else {
        float crown = tall > 8.0 ? CORNICE : 0.0;
        float up = vHeight - vDetail.z;
        float storeys = max(1.0, floor((tall - crown) / STOREY + 0.5));
        vec2 grid = vec2(vDetail.x, up / (tall - crown) * storeys);
        vec2 soft = clamp(fwidth(grid), vec2(0.001), vec2(0.5));
        vec2 at = fract(grid);
        float isSmall = smoothstep(0.34, 0.8, max(soft.x, soft.y));

        // Cream frames, and dark glass in them until somebody comes home.
        float frame = between(at.x, 0.19, 0.81, soft.x) * between(at.y, 0.14, 0.86, soft.y);
        float pane = between(at.x, 0.28, 0.72, soft.x) * between(at.y, 0.26, 0.77, soft.y);
        float person = hash(floor(grid) + roll * 97.0);
        float share = mix(0.34, 0.58, fract(roll * 7.0));
        // One window after another, and everything near the pointer.
        float home = step(person, share) * lightsOn(vDetail.w, roll * 0.5 + person / share * 1.5);
        home = max(home, step(person, 0.85) * torch(vAt));
        float average = share * lightsOn(vDetail.w, roll * 0.5 + 0.7);
        vec3 warm = mix(vec3(1.0, 0.72, 0.34), vec3(1.0, 0.88, 0.62), fract(person * 13.0));

        vec3 wall = inEvening(brick(roll, isTower), vFacing) * mix(0.72, 1.0, smoothstep(0.0, 16.0, up));
        vec3 edge = inEvening(trim, vFacing);
        vec3 near = mix(mix(wall, edge, frame * 0.85), mix(GLASS, warm, home), pane);
        vec3 far = mix(mix(wall, edge, 0.17), mix(GLASS, warm, average), 0.24);
        color = mix(near, far, isSmall);

        // Shops with striped awnings on the ground floor, as on the street below.
        bool isShop = !isTower && tall > 9.0 && up < STOREY && fract(roll * 23.0) > 0.3;
        if (isShop) {
          float isOn = lightsOn(vDetail.w, roll * 0.4);
          vec3 cloth = fract(roll * 29.0) < 0.5 ? vec3(0.76, 0.33, 0.25)
            : fract(roll * 29.0) < 0.75 ? vec3(0.25, 0.61, 0.58) : vec3(1.0, 0.73, 0.23);
          float stripe = step(0.5, fract(vDetail.x * 2.0));
          vec3 window = mix(GLASS, vec3(1.0, 0.80, 0.47), isOn * between(at.x, 0.1, 0.9, soft.x));
          color = up > 2.7 ? inEvening(mix(cloth, vec3(0.96, 0.92, 0.84), stripe), vFacing) * 1.25 : window;
        }
        // The cornice, and the shadow under it.
        float cornice = crown * smoothstep(-0.3, 0.3, vHeight - (vTop - crown));
        color = mix(color, edge, clamp(cornice, 0.0, 1.0));
        color += LAMP * exp(-vAt.y / 7.0) * 0.26 * lightsOn(vDetail.w, roll);
      }
      float shown = inCity(vAt);
      gl_FragColor = vec4(mix(color, HAZE, air(vAt)) * shown, shown);
    }
  `,
};

/**
 * Trees, water towers and vents: one model, many times. `spot` is x, z, the roof it stands on and
 * its size; `timing` makes it rise with its building.
 */
export const PROPS = {
  vertex: /* glsl */ `
    ${COMMON}
    ${RISE}
    attribute vec3 tint;
    attribute vec4 spot;
    attribute vec2 timing;
    varying vec3 vAt;
    varying vec3 vFacing;
    varying vec3 vTint;
    varying float vLamp;
    void main() {
      float outskirts = 1.0 - smoothstep(0.56, 0.84, length(spot.xy) / uRadius);
      float height = (spot.z + position.y * spot.w) * risen(timing.y, timing.x) * outskirts;
      // Turned a little differently each, so that they do not look like copies.
      float turn = timing.x * 6.28;
      mat2 around = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
      vec2 beside = around * position.xz * spot.w;
      vAt = vec3(spot.x + beside.x, height, spot.y + beside.y);
      vec2 facing = around * normal.xz;
      vFacing = vec3(facing.x, normal.y, facing.y);
      vTint = pow(tint, vec3(1.0 / 2.2));
      vLamp = spot.z > 0.0 ? 0.0 : lightsOn(timing.y, timing.x) * exp(-position.y / 6.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.0);
    }
  `,
  fragment: /* glsl */ `
    ${COMMON}
    varying vec3 vAt;
    varying vec3 vFacing;
    varying vec3 vTint;
    varying float vLamp;
    void main() {
      vec3 color = inEvening(vTint, normalize(vFacing));
      color += vTint * LAMP * (vLamp * 0.9 + torch(vAt) * 0.6);
      float shown = inCity(vAt);
      gl_FragColor = vec4(mix(color, HAZE, air(vAt)) * shown, shown);
    }
  `,
};

/** `detail` is metres along the street, the side (-1 or 1), its class and its distance. */
export const STREETS = {
  vertex: /* glsl */ `
    ${COMMON}
    attribute vec4 detail;
    varying vec3 vAt;
    varying vec4 vDetail;
    void main() {
      vAt = position;
      vDetail = detail;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragment: /* glsl */ `
    ${COMMON}
    varying vec3 vAt;
    varying vec4 vDetail;
    const float LAMP_SPACING = 34.0;
    const float CAR_SPACING = 58.0;

    void main() {
      float kind = floor(vDetail.z + 0.5);
      float halfWidth = kind < 1.5 ? 7.0 : kind < 2.5 ? 11.0 : 17.0;
      float across = vDetail.y * halfWidth;
      float soft = max(fwidth(vDetail.y), 0.01);
      float road = 1.0 - smoothstep(0.66 - soft, 0.66 + soft, abs(vDetail.y));
      float glow = 1.0 - smoothstep(0.5, 1.0, abs(vDetail.y));

      // Lamps stand on alternate sides, each with its pool of light on the road.
      float place = floor(vDetail.x / LAMP_SPACING);
      float side = mod(place, 2.0) * 2.0 - 1.0;
      float away = length(vec2(
        vDetail.x - (place + 0.5) * LAMP_SPACING,
        across - side * halfWidth * 0.4
      ));
      float on = lightsOn(vDetail.w, 0.0);
      float light = (exp(-away * away / (halfWidth * 7.0)) * 0.62 + exp(-away * away / 2.6)) * on;
      light *= 1.0 + torch(vAt) * 1.5;
      vec3 color = LAMP * light * (0.34 + kind * 0.14) * glow;

      // White dashes down the middle of the bigger streets, and a pale curb on every one.
      float dash = step(0.45, fract(vDetail.x / 9.0)) * step(1.5, kind);
      vec3 paint = vec3(0.075, 0.115, 0.140)
        + vec3(0.42, 0.46, 0.45) * dash * (1.0 - smoothstep(0.25, 0.55, abs(across)));
      float curb = smoothstep(0.60 - soft, 0.62, abs(vDetail.y));
      paint = mix(paint, vec3(0.34, 0.42, 0.44), curb);

      // Traffic on the bigger streets: white lamps come toward you, red ones leave.
      if (kind > 1.5) {
        float lane = across > 0.0 ? 1.0 : -1.0;
        float run = vDetail.x * lane - uClock * (8.0 + kind * 2.0);
        float car = floor(run / CAR_SPACING);
        float gap = fract(run / CAR_SPACING) * CAR_SPACING;
        float isThere = step(hash(vec2(car, kind + lane)), 0.42);
        float drift = across - lane * halfWidth * 0.26;
        float body = smoothstep(12.0, 0.0, CAR_SPACING - gap) * exp(-drift * drift / 2.0);
        vec3 lamps = lane > 0.0 ? vec3(0.62, 0.52, 0.38) : vec3(0.72, 0.16, 0.10);
        color += lamps * body * isThere * on;
      }
      float shown = inCity(vAt);
      vec3 ground = mix(paint, HAZE, air(vAt)) * road;
      gl_FragColor = vec4((ground + color * (1.0 - air(vAt))) * shown, road * shown);
    }
  `,
};

/** The ground under the city. */
export const GROUND = {
  vertex: /* glsl */ `
    varying vec3 vAt;
    void main() {
      vAt = position;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragment: /* glsl */ `
    ${COMMON}
    varying vec3 vAt;
    /** Hash of the corners, blended across each square. */
    float patches(vec2 at) {
      vec2 square = floor(at);
      vec2 share = smoothstep(0.0, 1.0, fract(at));
      return mix(
        mix(hash(square), hash(square + vec2(1.0, 0.0)), share.x),
        mix(hash(square + vec2(0.0, 1.0)), hash(square + vec2(1.0)), share.x),
        share.y
      );
    }
    void main() {
      // Paving, with lawns between the buildings.
      float lawn = smoothstep(0.46, 0.54, patches(vAt.xz / 46.0));
      vec3 color = mix(vec3(0.165, 0.225, 0.255), vec3(0.075, 0.215, 0.165), lawn);
      color += LAMP * torch(vAt) * 0.14;
      float shown = inCity(vAt);
      gl_FragColor = vec4(mix(color, HAZE, air(vAt)) * shown, shown);
    }
  `,
};

/**
 * Barriers. One flat square per barrier lies on the street and carries the rings; a second one
 * stands up and always faces the camera, with the beam and its light. `spot` is x, z, the second it
 * lands and a number of its own.
 */
export const BARRIERS = {
  vertex: /* glsl */ `
    ${COMMON}
    attribute vec4 spot;
    uniform float uSink;
    uniform float uSize;    // metres across
    uniform float uIsBeam;  // 1 for the standing square
    varying vec2 vSquare;
    varying float vAge;
    varying float vShown;

    float landing(float t) {
      if (t < 0.55) return (t / 0.55) * (t / 0.55);
      float rest = (t - 0.55) / 0.45;
      return 1.0 - 0.14 * sin(rest * 3.14159) * (1.0 - rest);
    }
    void main() {
      vSquare = position.xy * 2.0;
      vAge = uClock - spot.z;
      vShown = step(0.0, vAge) * (1.0 - uSink);
      vec3 at = vec3(spot.x, 0.6, spot.y);
      if (uIsBeam > 0.5) {
        vec3 toEye = normalize(vec3(uEye.x - at.x, 0.0, uEye.z - at.z));
        vec3 right = vec3(toEye.z, 0.0, -toEye.x);
        float fall = (1.0 - landing(clamp(vAge / 0.75, 0.0, 1.0))) * uSize * 2.2;
        at += right * position.x * uSize * 0.34 + vec3(0.0, (position.y + 0.5) * uSize + fall, 0.0);
      } else {
        at += vec3(position.x, 0.0, -position.y) * uSize;
      }
      gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
    }
  `,
  fragment: /* glsl */ `
    ${COMMON}
    uniform float uIsBeam;
    uniform float uIsStill;
    varying vec2 vSquare;
    varying float vAge;
    varying float vShown;
    const vec3 CORAL = vec3(1.0, 0.42, 0.33);

    void main() {
      float light = 0.0;
      if (uIsBeam > 0.5) {
        float up = vSquare.y * 0.5 + 0.5;
        float stem = exp(-vSquare.x * vSquare.x * 320.0) * smoothstep(0.0, 0.2, up) * step(up, 0.86);
        // The square is narrower than it is tall, so the head stays round.
        float head = length(vec2(vSquare.x * 0.34, (up - 0.86) * 2.0));
        light = stem * mix(0.35, 0.95, up)
          + (1.0 - smoothstep(0.055, 0.075, head)) * 1.5
          + exp(-head * head * 70.0) * 0.6;
      } else {
        float reach = length(vSquare);
        float beat = uIsStill > 0.5 ? 0.45 : fract(max(vAge - 0.45, 0.0) / 2.4);
        float landed = step(0.42, vAge);
        float ring = exp(-pow((reach - beat) * 14.0, 2.0)) * (1.0 - beat);
        light = landed * (ring * 1.3 + exp(-reach * reach * 26.0) * 0.9);
      }
      gl_FragColor = vec4(CORAL * light * vShown, 0.0);
    }
  `,
};
