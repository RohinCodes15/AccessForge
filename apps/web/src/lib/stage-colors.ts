/**
 * The dark stage's colours for what cannot read CSS variables: map paint and 3D scenes. Each equals
 * the token of the same name under `af-night` in styles/tokens.css, and contrast.test.ts checks it.
 */
export const STAGE_COLORS = {
  canvas: "#152d2c",
  well: "#0d201f",
  ink: "#f3f7f4",
  route: "#74e0ab",
  error: "#ffa092",
  info: "#9bd3f7",
  lamp: "#e1b454",
  "lamp-hot": "#f4d68c",
  "place-transit": "#d3e4e0",
} as const;
