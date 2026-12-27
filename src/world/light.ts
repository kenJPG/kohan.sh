import { multiply, orthographic, transform, translation, view, type Mat4, type Vec3 } from './mat4';

// One sun, over the viewer's left shoulder, so shadows fall away to the right
// where the camera can see them.
const raw: Vec3 = [-0.72, 1, 0.42];
const length = Math.hypot(...raw);
export const SUN = raw.map((c) => c / length) as Vec3;

const SUN_YAW = Math.atan2(SUN[0], SUN[2]), SUN_PITCH = Math.asin(SUN[1]);
const SUN_VIEW = view([0, 0, 0], SUN_YAW, SUN_PITCH);

/**
 * What the sun sees within `radius` of a point. Following the camera keeps
 * shadows sharp up close; moving in whole texels keeps them from crawling.
 */
export function sunMatrix(centre: Vec3, radius: number): Mat4 {
  const texel = (radius * 2) / SHADOW_SIZE;
  const [x, y, z] = transform(SUN_VIEW, centre);
  const snap = (v: number) => Math.round(v / texel) * texel;
  return multiply(orthographic(radius, 10, 130), multiply(translation(-snap(x), -snap(y), -z - 70), SUN_VIEW));
}

export const SHADOW_SIZE = 2048;

/** Shared by the block and entity shaders. `n` is the surface normal. */
export const SUNLIGHT = `
uniform vec3 focusAt, focusHalf; uniform float far;
/** How much of a point is left, once it is away from the scene being read. */
float close(vec3 w) { return 1. - far * smoothstep(.5, 8., length(max(abs(w - focusAt) - focusHalf, 0.))); }
uniform highp sampler2DShadow shade; uniform mat4 sun;
const vec3 SUN = vec3(${SUN.map((c) => c.toFixed(5)).join(',')});
float sunlight(vec3 w, vec3 n) {
  if (dot(n, SUN) <= 0.02) return 0.;
  vec3 c = (sun * vec4(w + n * .06, 1.)).xyz * .5 + .5;
  c.z -= .0008;
  if (any(greaterThan(abs(c.xy - .5), vec2(.5)))) return 1.;
  float v = 0.;
  for (int i = 0; i < 4; i++) v += texture(shade, vec3(c.xy + (vec2(i & 1, i >> 1) - .5) * ${(1.6 / SHADOW_SIZE).toFixed(6)}, c.z));
  return v * .25;
}
// Warm in the sun, blue in the shade, as daylight is.
vec3 lit(vec3 c, float s) { return min(c * mix(vec3(.62, .69, .86), vec3(1.26, 1.2, 1.08), s), 1.); }
`;
