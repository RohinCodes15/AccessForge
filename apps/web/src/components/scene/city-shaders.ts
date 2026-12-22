// How the night city is lit, worked out on the graphics card. Colours are written as they appear on
// screen, already multiplied by their alpha; an alpha of 0 adds light to whatever is behind, page
// included. Toward the edge of the model roofs come down and the ground fades out, so the page's own
// evening sky shows through behind it and the city never ends in a hard line.

const COMMON = /* glsl */ `
  precision highp float;
  const vec3 LAMP = vec3(1.0, 0.70, 0.30);
  const vec3 HAZE = vec3(0.24, 0.33, 0.40);

  uniform float uClock;   // seconds since this city began to rise
  uniform float uRadius;  // metres from the middle to the edge
  uniform vec3 uEye;
  uniform vec3 uTorch;    // the pointer on the ground: x, z and strength

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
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

const RISE = /* glsl */ `
  uniform float uSink;  // 0 standing, 1 gone, while one city makes way for another
  /** Passes its height a little, then settles. */
  float risen(float distance, float roll) {
    float t = clamp((uClock - distance * 1.1 - roll * 0.35) / 1.2, 0.0, 1.0);
    float back = t - 1.0;
    return (1.0 + 2.5 * back * back * back + 1.5 * back * back) * (1.0 - uSink);
  }
`;

/** `detail` is metres along the wall, a number of the building's own, its base and its distance. */
export const BUILDINGS = {
  vertex: /* glsl */ `
    ${COMMON}
    ${RISE}
    attribute vec4 detail;
    varying vec3 vAt;
    varying vec3 vFacing;
    varying vec4 vDetail;
    varying float vHeight;
    void main() {
      vHeight = position.y;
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
    const vec3 AFTERGLOW = normalize(vec3(-0.75, 0.2, -0.62));

    /** One pane per storey and bay. Far away, where panes are smaller than a pixel, their average. */
    float windows(float share, float roll) {
      vec2 grid = vec2(vDetail.x / 4.2, (vHeight - vDetail.z) / 3.7);
      vec2 soft = max(fwidth(grid), vec2(0.001));
      vec2 at = fract(grid);
      vec2 edge = smoothstep(vec2(0.2) - soft, vec2(0.2) + soft, at)
        * (1.0 - smoothstep(vec2(0.8) - soft, vec2(0.8) + soft, at));
      float lit = step(hash(floor(grid) + roll * 97.0), share);
      float isSmall = smoothstep(0.3, 0.85, max(soft.x, soft.y));
      return mix(edge.x * edge.y * lit, 0.36 * share, isSmall);
    }

    void main() {
      float roll = vDetail.y;
      bool isRoof = vFacing.y > 0.5;
      float tall = smoothstep(4.0, 90.0, vAt.y);
      vec3 color = isRoof
        ? mix(vec3(0.075, 0.195, 0.245), vec3(0.115, 0.265, 0.325), roll)
        : mix(vec3(0.030, 0.100, 0.138), vec3(0.070, 0.190, 0.245), tall);
      // The last light of the day catches one side of the tall buildings.
      color += vec3(0.60, 0.31, 0.23) * max(dot(vFacing, AFTERGLOW), 0.0) * mix(0.10, 0.52, tall);
      if (!isRoof) {
        float on = lightsOn(vDetail.w, roll);
        float share = mix(0.24, 0.42, fract(roll * 7.0)) * on + torch(vAt) * 0.55;
        vec3 warm = mix(vec3(1.0, 0.66, 0.30), vec3(1.0, 0.87, 0.64), fract(roll * 13.0));
        color += warm * windows(share, roll);
        color += LAMP * exp(-vAt.y / 9.0) * 0.30 * on;
      }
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
      float road = 1.0 - smoothstep(0.35, 1.0, abs(vDetail.y));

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
      vec3 color = vec3(0.035, 0.08, 0.095) * road + LAMP * light * (0.42 + kind * 0.2) * road;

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
      gl_FragColor = vec4(color * (1.0 - air(vAt)) * inCity(vAt), 0.0);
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
    void main() {
      vec3 color = vec3(0.027, 0.094, 0.129) + LAMP * torch(vAt) * 0.10;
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
