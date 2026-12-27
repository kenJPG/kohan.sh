export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const load = async (src) => { const i = Object.assign(new Image(), { src }); await i.decode(); return i; };
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export function program(gl, vert, frag) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const x = gl.createShader(t); gl.shaderSource(x, '#version 300 es\nprecision highp float;' + s); gl.compileShader(x);
    if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x);
  }
  gl.linkProgram(p); const at = {};
  for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const { name } = gl.getActiveUniform(p, i); at[name.replace('[0]', '')] = gl.getUniformLocation(p, name); }
  return { p, at };
}
export function texture(gl, unit, image) {
  gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
}
export const FULL = 'void main(){vec2 p=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(p,0.,1.);}';
/** Draws when the page moves, and all the time unless motion is reduced. */
export function run(draw) {
  let raf = 0; const loop = (t) => { raf = 0; draw(t / 1000); if (!calm && !document.hidden) wake(); }; const wake = () => { raf ||= requestAnimationFrame(loop); };
  for (const e of ['scroll', 'resize', 'visibilitychange']) (e === 'visibilitychange' ? document : window).addEventListener(e, wake, { passive: true }); wake(); return wake;
}
