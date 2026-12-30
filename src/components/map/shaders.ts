/** The map's materials. Colors come in as the design tokens' own values, so nothing here converts them. */
const noise = /* glsl */ `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return v; }`;
/** What lies beyond the thing you're looking at sinks toward the dark, but never quite vanishes. */
const haze = /* glsl */ `uniform float uHaze, uFocus; float clear(float d) { return max(0.22, exp(-max(0.0, d - uFocus) * uHaze)); }`;

const bodyVertex = /* glsl */ `
attribute vec2 aKind; // seed, and 1 for a star
varying vec3 vNormal, vLocal, vView, vColor; varying vec2 vKind; varying float vFar;
void main() {
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0), view = viewMatrix * world;
  vNormal = normalize(mat3(modelMatrix * instanceMatrix) * normal); vLocal = position; vColor = instanceColor; vKind = aKind; vFar = -view.z;
  vView = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - world.xyz);
  gl_Position = projectionMatrix * view;
}`;
const bodyHead = /* glsl */ `precision highp float; varying vec3 vNormal, vLocal, vView, vColor; varying vec2 vKind; varying float vFar; uniform vec3 uDark; uniform float uTime; ${haze}`;
export const sphere = {
  vertexShader: bodyVertex,
  fragmentShader: /* glsl */ `${bodyHead} ${noise}
void main() {
  vec3 n = normalize(vNormal); float facing = max(0.0, dot(n, normalize(vView))); vec3 p = vLocal * 1.8 + vKind.x * 31.0; vec3 color;
  if (vKind.y > 0.5) {
    float boil = fbm(p * 2.2 + uTime * 0.05); color = mix(vColor, vec3(1.0, 0.97, 0.9), 0.25 + 0.75 * pow(facing, 1.4) * (0.55 + 0.6 * boil));
  } else {
    float band = fract(vKind.x * 7.3) > 0.6 ? fbm(vec3(p.x * 0.4, p.y * 4.0, p.z * 0.4)) : fbm(p * 1.7); float land = smoothstep(0.42, 0.62, band);
    vec3 ground = mix(vColor * 0.62, mix(vColor, vec3(0.92, 0.93, 0.96), 0.22), land); ground *= 0.86 + 0.28 * fbm(p * 6.0);
    float light = dot(n, normalize(vec3(-0.5, 0.65, 0.55)));
    color = ground * (0.1 + 1.05 * smoothstep(-0.18, 0.9, light)) + vColor * pow(1.0 - facing, 3.0) * (0.25 + 0.6 * max(0.0, light + 0.3));
  }
  gl_FragColor = vec4(mix(uDark, color, clear(vFar)), 1.0);
}`,
};
export const solid = {
  vertexShader: bodyVertex,
  fragmentShader: /* glsl */ `${bodyHead}
void main() {
  vec3 n = normalize(vNormal); float light = dot(n, normalize(vec3(-0.5, 0.65, 0.55))), edge = pow(1.0 - abs(dot(n, normalize(vView))), 2.0);
  vec3 color = vColor * (vKind.y > 0.5 ? 1.0 : 0.22 + 0.75 * max(0.0, light) + 0.5 * edge);
  gl_FragColor = vec4(mix(uDark, color, clear(vFar)), 1.0);
}`,
};
/** Rings, and the disk of a black hole when aKind.y is 1. The flat ring runs from 0 to 1 across. */
export const ring = {
  vertexShader: bodyVertex.replace("vLocal = position;", "vLocal = vec3(uv, length(position.xz));"),
  fragmentShader: /* glsl */ `${bodyHead} ${noise}
void main() {
  float r = vLocal.x, a = vLocal.y * 6.28318, alpha; vec3 color = vColor;
  if (vKind.y > 0.5) { float swirl = fbm(vec3(cos(a + r * 5.0 - uTime * 0.3) * 3.0, sin(a + r * 5.0 - uTime * 0.3) * 3.0, r * 7.0)); alpha = (1.0 - r) * (0.35 + 1.1 * swirl) * smoothstep(0.0, 0.06, r); color = mix(vColor, vec3(1.0, 0.96, 0.88), pow(1.0 - r, 3.0)); }
  else { alpha = (0.25 + 0.5 * noise(vec3(r * 22.0 + vKind.x * 9.0, 0.0, 0.0))) * smoothstep(0.0, 0.08, r) * smoothstep(1.0, 0.86, r); color *= 0.85; }
  gl_FragColor = vec4(color, alpha * clear(vFar));
}`,
};
/** Soft points of light: glows, stars, dust. Sizes are in map units, so they grow as you come closer. */
export const dust = {
  vertexShader: /* glsl */ `
attribute float aSize; attribute vec4 aColor; uniform float uScale, uTime, uLeast, uTwinkle; varying vec4 vColor; ${haze}
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * view;
  float size = aSize * uScale / (isOrthographic ? 1.0 : max(0.05, -view.z)); gl_PointSize = clamp(size, uLeast, 900.0);
  float wink = 1.0 - uTwinkle * (0.5 + 0.5 * sin(uTime * (0.6 + fract(aSize * 91.7)) + position.x * 40.0 + position.y * 23.0));
  // What fills the screen fades out, so flying into a cloud doesn't blind you.
  vColor = vec4(aColor.rgb, aColor.a * wink * clear(-view.z) * smoothstep(900.0, 300.0, size) * min(1.0, size / uLeast + 0.35));
}`,
  fragmentShader: /* glsl */ `precision highp float; varying vec4 vColor; uniform float uCore;
void main() { float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float soft = pow(1.0 - d, 2.2), core = smoothstep(0.22, 0.0, d) * uCore; gl_FragColor = vec4(mix(vColor.rgb, vec3(1.0), core * 0.6), vColor.a * (soft + core)); }`,
};
/** A line with soft edges, drawn as one flat piece for each short stretch. */
export const ribbon = {
  vertexShader: /* glsl */ `
attribute vec3 aStart, aEnd; attribute vec2 aFar; attribute vec3 aPath; // length, share drawn, tone
uniform vec2 uScreen; uniform float uScale, uWidth, uSpread; varying float vAcross, vFar, vDeep; varying vec3 vPath; varying float vThin;
void main() {
  vec4 a = modelViewMatrix * vec4(aStart, 1.0), b = modelViewMatrix * vec4(aEnd, 1.0); float near = -0.12, fa = aFar.x, fb = aFar.y;
  if (!isOrthographic) { // A stretch that passes the eye is cut where it does
    if (a.z > near && b.z > near) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    if (a.z > near) { float t = (near - b.z) / (a.z - b.z); a = mix(b, a, t); fa = mix(fb, fa, t); } else if (b.z > near) { float t = (near - a.z) / (b.z - a.z); b = mix(a, b, t); fb = mix(fa, fb, t); }
  }
  vec4 pa = projectionMatrix * a, pb = projectionMatrix * b; vec2 way = (pb.xy / pb.w - pa.xy / pa.w) * uScreen; way = length(way) > 0.0001 ? normalize(way) : vec2(1.0, 0.0);
  vec4 here = position.x < 0.5 ? pa : pb; float deep = position.x < 0.5 ? -a.z : -b.z, wide = uWidth * uScale / (isOrthographic ? 1.0 : max(0.1, deep)); vThin = min(1.0, wide / 1.3 + 0.25);
  float reach = clamp(wide, 1.3, 60.0) * uSpread; here.xy += vec2(-way.y, way.x) * position.y * reach / uScreen * here.w;
  gl_Position = here; vAcross = position.y * uSpread; vFar = position.x < 0.5 ? fa : fb; vDeep = deep; vPath = aPath;
}`,
  fragmentShader: /* glsl */ `precision highp float; varying float vAcross, vFar, vDeep, vThin; varying vec3 vPath; uniform vec3 uColor; uniform vec2 uDash; uniform float uTime, uFlow, uGlow; ${haze}
void main() {
  if (vFar > vPath.x * vPath.y) discard;
  float core = smoothstep(1.0, 0.45, abs(vAcross)), halo = uGlow * 0.32 * exp(-abs(vAcross) * 0.9);
  if (uDash.y > 0.0) { float t = mod(vFar - uTime * uFlow, uDash.x + uDash.y), soft = 0.12 * uDash.x; core *= smoothstep(0.0, soft, t) * smoothstep(uDash.x + soft, uDash.x, t); halo *= 0.4; }
  else if (abs(uFlow) > 0.0) { float beat = pow(0.5 + 0.5 * cos((vFar - uTime * uFlow) * 0.698), 8.0); core *= 0.62 + 0.9 * beat; halo *= 0.8 + 1.6 * beat; }
  float tip = vPath.y < 1.0 ? 1.0 + 1.5 * smoothstep(1.2, 0.0, vPath.x * vPath.y - vFar) : 1.0;
  gl_FragColor = vec4(uColor * tip, (core * 0.85 + halo) * vPath.z * vThin * clear(vDeep));
}`,
};
export const shell = {
  vertexShader: /* glsl */ `varying vec3 vNormal, vView; varying float vFar; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); vNormal = normalize(normalMatrix * normal); vView = isOrthographic ? vec3(0, 0, 1) : normalize(-v.xyz); vFar = -v.z; gl_Position = projectionMatrix * v; }`,
  fragmentShader: /* glsl */ `precision highp float; varying vec3 vNormal, vView; varying float vFar; uniform vec3 uColor; uniform float uAlpha; ${haze}
void main() { float edge = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), 2.4); gl_FragColor = vec4(uColor, (0.035 + edge * 0.42) * uAlpha * clear(vFar)); }`,
};
export const picture = {
  vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vNormal, vView; varying float vFar; void main() { vec4 w = modelMatrix * vec4(position, 1.0), v = viewMatrix * w; vUv = uv; vNormal = normalize(mat3(modelMatrix) * normal); vView = normalize(cameraPosition - w.xyz); vFar = -v.z; gl_Position = projectionMatrix * v; }`,
  fragmentShader: /* glsl */ `precision highp float; varying vec2 vUv; varying vec3 vNormal, vView; varying float vFar; uniform sampler2D uImage; uniform vec3 uColor, uDark; ${haze}
void main() { vec3 n = normalize(vNormal); float light = dot(n, normalize(vec3(-0.5, 0.65, 0.55))); vec3 c = texture2D(uImage, vUv).rgb * (0.14 + 1.05 * smoothstep(-0.18, 0.9, light)) + uColor * pow(1.0 - max(0.0, dot(n, vView)), 3.0) * 0.5; gl_FragColor = vec4(mix(uDark, c, clear(vFar)), 1.0); }`,
};
/** The dark behind everything, with two faint washes of light so it has a direction. */
export const sky = {
  vertexShader: /* glsl */ `varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }`,
  fragmentShader: /* glsl */ `precision highp float; varying vec3 vWay; uniform vec3 uDark, uDusk, uTide; ${noise}
void main() { vec3 w = normalize(vWay); float cloud = fbm(w * 2.6 + 4.0); vec3 c = uDark + (uDusk - uDark) * 0.55 * smoothstep(0.1, 1.0, dot(w, normalize(vec3(-0.6, 0.35, -0.5)))) * cloud * 1.6 + (uTide - uDark) * 0.6 * smoothstep(0.2, 1.0, dot(w, normalize(vec3(0.7, -0.3, 0.4)))) * cloud * 1.6; gl_FragColor = vec4(c, 1.0); }`,
};
