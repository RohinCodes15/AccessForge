import { EVENING, MASONRY } from "./city-shaders";

// The home page's night city (city-shaders.ts) on the real maps: the same brick, windows and
// awnings, at every building's true outline. Seen from afar it is quiet, so that barriers stay the
// brightest things on the map; it takes on its colours as the camera comes down. Places people
// travel to wear their colour as a crown round the roof.

/** Buildings with a place in them are looked up in a picture this many pixels wide. */
export const LOOKUP_WIDTH = 64;

const SHARED = /* glsl */ `
  /** The air between the camera and the far end of the view (map-night.ts: the ground is NIGHT.land). */
  const vec3 HAZE = vec3(0.083, 0.170, 0.168);
  /** The middle of the view on the ground, and how far from there anything is drawn. */
  uniform vec3 uFocus;
  uniform float uNear;    // 0 from afar, 1 down in the streets
  float farness(vec2 at) {
    return smoothstep(uFocus.z * 0.45, uFocus.z, distance(at, uFocus.xy));
  }
`;

export const BLOCKS = {
  vertex: /* glsl */ `
    ${SHARED}
    attribute vec4 place;
    attribute vec4 facing;
    attribute vec4 wall;
    uniform mat4 uTile;
    uniform float uRise;    // how much taller than mapped, growing as the camera comes down
    uniform highp sampler2D uPlaces;
    varying vec3 vFacing;
    varying vec3 vWall;     // windows along, metres up from its foot, metres down from its top
    varying float vFar;
    varying float vRoll;
    flat varying float vKind;
    flat varying float vTall;
    flat varying float vFoot;
    flat varying vec2 vPlace;
    void main() {
      vec3 at = place.xyz / 10.0;
      vFar = farness(at.xz);
      vFacing = facing.xyz;
      vRoll = facing.w;
      vKind = wall.w;
      vWall = vec3(wall.x, at.y - wall.y / 10.0, wall.z / 10.0 - at.y);
      vTall = (wall.z - wall.y) / 10.0;
      vFoot = wall.y;
      int number = int(place.w);
      vPlace = texelFetch(uPlaces, ivec2(number % ${LOOKUP_WIDTH}, number / ${LOOKUP_WIDTH}), 0).rg * 255.0;
      // Blocks at the end of the view sink into the haze instead of piling up on the horizon.
      float sunk = 1.0 - smoothstep(0.55, 1.0, vFar);
      gl_Position = uTile * vec4(at.x, at.y * uRise * sunk, at.z, 1.0);
    }
  `,
  fragment: /* glsl */ `
    precision highp float;
    ${EVENING}
    ${SHARED}
    ${MASONRY}
    uniform vec3 uPlaceColor[5];
    varying vec3 vFacing;
    varying vec3 vWall;
    varying float vFar;
    varying float vRoll;
    flat varying float vKind;
    flat varying float vTall;
    flat varying float vFoot;
    flat varying vec2 vPlace;
    const vec3 GLASS = vec3(0.055, 0.150, 0.190);
    const vec3 TRIM = vec3(0.86, 0.80, 0.68);
    /** What every building is made of from afar: slate, a little lighter than the ground. */
    const vec3 SLATE = vec3(0.40, 0.55, 0.55);
    const float STOREY = 3.3;
    const float TOWER = 38.0;

    void main() {
      float roll = vRoll;
      bool isTower = vTall > TOWER;
      bool isHouse = vTall < 9.6;
      vec3 facing = normalize(vFacing);
      // Fewer reds than on the home page: here red is the colour of a barrier.
      vec3 masonry = mix(brick(roll, isTower), vec3(0.62, 0.58, 0.50), isHouse ? 0.45 : 0.18);
      vec3 paint = mix(SLATE, masonry, mix(0.30, 0.82, uNear));
      vec3 color;
      if (vKind > 2.5) {
        // Air conditioners and water tanks.
        vec3 made = vKind > 3.5 ? vec3(0.50, 0.33, 0.22) : vec3(0.44, 0.52, 0.53);
        color = inEvening(mix(vec3(0.27, 0.38, 0.38), made, mix(0.4, 1.0, uNear)), facing);
      } else if (vKind > 0.5) {
        bool isPitched = vKind > 1.5;
        vec3 roof = mix(roofing(roll, isPitched), vec3(0.30, 0.41, 0.42), isPitched ? 0.35 : 0.25);
        roof = mix(vec3(0.25, 0.38, 0.38), roof, mix(0.35, 1.0, uNear));
        if (isPitched) {
          // Rows of shingles, once they are wide enough to see.
          float row = vWall.y * 3.2;
          float soft = fwidth(row);
          roof *= 1.0 - 0.13 * step(0.72, fract(row)) * (1.0 - smoothstep(0.25, 0.7, soft));
        }
        color = inEvening(roof, facing) * 0.92;
      } else {
        float up = vWall.y;
        float crown = vTall > 7.0 ? 1.1 : 0.0;
        float storeys = max(1.0, floor((vTall - crown) / STOREY + 0.5));
        vec2 grid = vec2(vWall.x, up / max(vTall - crown, 0.1) * storeys);
        vec2 soft = clamp(fwidth(grid), vec2(0.001), vec2(0.5));
        vec2 at = fract(grid);
        float isSmall = smoothstep(0.30, 0.75, max(soft.x, soft.y));
        float hasRoom = step(0.0001, vWall.x + fwidth(vWall.x));

        float frame = between(at.x, 0.20, 0.80, soft.x) * between(at.y, 0.18, 0.84, soft.y) * hasRoom;
        float pane = between(at.x, 0.28, 0.72, soft.x) * between(at.y, 0.27, 0.76, soft.y) * hasRoom;
        float person = hash(floor(grid) + floor(roll * 97.0) + floor(facing.xz * 7.0));
        float share = mix(0.12, isTower ? 0.24 : 0.32, fract(roll * 7.0));
        float home = step(person, share);
        vec3 warm = mix(vec3(0.98, 0.70, 0.36), vec3(0.98, 0.86, 0.62), fract(person * 53.0));

        vec3 wall = inEvening(paint, facing) * mix(0.62, 1.0, smoothstep(0.0, 9.0, up));
        vec3 edge = inEvening(TRIM, facing);
        vec3 near = mix(mix(wall, edge, frame * 0.62), mix(GLASS, warm, home), pane);
        vec3 far = mix(mix(wall, edge, 0.10), mix(GLASS, warm, share), 0.17);
        color = mix(near, far, isSmall);

        // Shops with striped awnings on the ground floor, as on the home page's streets.
        bool isShop = vFoot < 0.5 && !isTower && !isHouse && up < STOREY && fract(roll * 23.0) > 0.45;
        if (isShop) {
          vec3 cloth = fract(roll * 29.0) < 0.4 ? vec3(0.62, 0.42, 0.30)
            : fract(roll * 29.0) < 0.75 ? vec3(0.25, 0.61, 0.58) : vec3(0.90, 0.68, 0.28);
          float stripe = mix(step(0.5, fract(vWall.x * 2.0)), 0.5, isSmall);
          vec3 window = mix(wall, mix(GLASS, vec3(0.98, 0.78, 0.47), 0.62), between(at.x, 0.1, 0.9, soft.x));
          color = up > 2.1 ? inEvening(mix(cloth, vec3(0.92, 0.88, 0.80), stripe), facing) : window;
        }
        // The inner side of the rim round a flat roof. The map's y runs south, which turns faces over.
        if (gl_FrontFacing) color = inEvening(vec3(0.27, 0.38, 0.38), -facing) * 0.8;
        // The cornice, and lamp light from the street on the foot of the wall.
        else color = mix(color, edge * 0.82, step(vWall.z, crown) * 0.7);
        if (vFoot < 0.5) color += LAMP * exp(-up / 3.2) * mix(0.05, 0.16, uNear);
      }

      if (vPlace.x > 0.5) {
        vec3 own = uPlaceColor[int(vPlace.x + 0.5) - 1];
        bool isPointedAt = mod(vPlace.y + 0.5, 2.0) >= 1.0;
        bool hasCrown = vPlace.y > 1.5;
        float lit = isPointedAt ? 0.55 : 0.0;
        if (vKind > 0.5) color = mix(color, own * 0.62, 0.34 + lit * 0.6);
        else {
          float band = min(1.9, vTall * 0.28);
          color = mix(color, own * mix(0.45, 0.7, facing.x * 0.5 + 0.5), 0.16 + lit * 0.5);
          // The crown, and its light on the wall below it.
          if (hasCrown) {
            color += own * 0.24 * exp(-max(vWall.z - band, 0.0) / 3.0);
            color = mix(color, own * (isPointedAt ? 1.12 : 0.88), step(vWall.z, band));
          }
        }
      }
      // Quieter from afar.
      color *= mix(0.74, 1.0, uNear);
      gl_FragColor = vec4(mix(color, HAZE, clamp(vFar * 1.15, 0.0, 1.0)), 1.0);
    }
  `,
};

/** Trees and landmarks. `spot` is where each stands, its size and a number of its own. */
export const PROPS = {
  vertex: /* glsl */ `
    ${SHARED}
    attribute vec4 tint;
    attribute vec4 spot;
    uniform mat4 uTile;
    uniform float uRise;
    varying vec3 vFacing;
    varying vec4 vTint;
    varying float vFar;
    void main() {
      vFar = farness(spot.xy);
      float turn = spot.w * 6.28;
      mat2 around = mat2(cos(turn), -sin(turn), sin(turn), cos(turn));
      vec2 at = spot.xy + around * position.xz * spot.z;
      vec2 facing = around * normal.xz;
      vFacing = vec3(facing.x, normal.y, facing.y);
      // No two trees are quite the same green.
      vTint = vec4(tint.rgb * (0.88 + 0.24 * fract(spot.w * 17.0)), tint.a);
      float sunk = 1.0 - smoothstep(0.55, 1.0, vFar);
      gl_Position = uTile * vec4(at.x, position.y * spot.z * uRise * sunk, at.y, 1.0);
    }
  `,
  fragment: /* glsl */ `
    precision highp float;
    ${EVENING}
    ${SHARED}
    varying vec3 vFacing;
    varying vec4 vTint;
    varying float vFar;
    void main() {
      vec3 color = mix(inEvening(vTint.rgb, normalize(vFacing)), vTint.rgb, vTint.a);
      color *= mix(0.78, 1.0, uNear);
      gl_FragColor = vec4(mix(color, HAZE, clamp(vFar * 1.15, 0.0, 1.0)), 1.0);
    }
  `,
};

/** Evening air that lies on the ground, thicker toward the end of the view. */
export const AIR = {
  vertex: /* glsl */ `
    attribute vec2 corner;
    uniform mat4 uTile;
    varying vec2 vAt;
    uniform vec3 uFocus;
    void main() {
      vAt = uFocus.xy + corner * uFocus.z * 9.0;
      gl_Position = uTile * vec4(vAt.x, 0.0, vAt.y, 1.0);
    }
  `,
  fragment: /* glsl */ `
    precision highp float;
    ${SHARED}
    varying vec2 vAt;
    void main() {
      float air = farness(vAt) * 0.93;
      gl_FragColor = vec4(HAZE * air, air);
    }
  `,
};
