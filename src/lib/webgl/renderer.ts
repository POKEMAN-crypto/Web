// A small WebGL2 renderer for showpieces: polished metal, velvet, lacquered
// wood, one shadow-casting lamp and a photo studio's soft lights to reflect.

import { basisOf, mul, multiply, norm, orthographic, viewMatrix, type Mat4, type Vec3 } from "./math";
import { STRIDE, type Shape } from "./shapes";

// What a surface does beyond its colour (uKind in the shader).
export const VELVET = 1;
export const WOOD = 2;
export const HAMMERED = 3;
export const PRINTED = 4;
export const FLOOR = 5;
export const EMBLEM = 6;
export const ENGRAVED = 7;

export interface Material {
  color: Vec3;
  metal: number;
  rough: number;
  /** Clear lacquer on top, 0 to 1. */
  coat?: number;
  kind?: number;
  texture?: WebGLTexture;
}

export interface Mesh {
  vao: WebGLVertexArrayObject;
  count: number;
}

export interface Draw {
  mesh: Mesh;
  material: Material;
  at: Mat4;
}

export interface Frame {
  camera: Mat4;
  eye: Vec3;
  /** A small warm lamp, e.g. by the pointer, and its strength. */
  lamp: Vec3;
  lampPower: number;
  draws: Draw[];
  /** How dark it gets behind what's held up, 0 to 1. */
  veil: number;
  /** Held up in front of everything. */
  held: Draw[];
}

const VERTEX = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNormal; layout(location=2) in vec2 aUv; layout(location=3) in float aOpen;
uniform mat4 uModel, uCamera, uLight;
out vec3 vPos, vNormal, vLocal, vLocalN; out vec2 vUv; out float vOpen; out vec4 vShade;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vPos = w.xyz; vNormal = mat3(uModel) * aNormal; vLocal = aPos; vLocalN = aNormal; vUv = aUv; vOpen = aOpen;
  vShade = uLight * vec4(w.xyz + normalize(vNormal) * 0.03, 1.0);
  gl_Position = uCamera * w;
}`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 vPos, vNormal, vLocal, vLocalN; in vec2 vUv; in float vOpen; in vec4 vShade;
uniform mat4 uModel; uniform vec3 uColor, uEye, uLamp, uSun; uniform float uMetal, uRough, uCoat, uLampPower, uShadows; uniform int uKind;
uniform sampler2DShadow uShadow; uniform sampler2D uTexture;
out vec4 color;

float hash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);
}
vec3 noise3(vec3 p){ return vec3(noise(p), noise(p+19.7), noise(p+47.3)) - .5; }

// A soft rectangular light seen in direction d; rougher surfaces see it blurred.
float softbox(vec3 d, vec3 n, vec2 size, float blur){
  float c = dot(d, n);
  if (c <= 0.) return 0.;
  vec3 u = normalize(cross(vec3(0,1,0), n)); vec3 v = cross(n, u);
  vec2 p = abs(vec2(dot(d,u), dot(d,v)) / c);
  vec2 e = 1. - smoothstep(max(size - blur, vec2(0)), size + blur, p);
  vec2 k = size / (size + blur * .6);
  return e.x * e.y * k.x * k.y * smoothstep(0., .25, c);
}
vec3 studio(vec3 d, float rough){
  float b = .03 + rough * 1.1;
  // Red velvet below, a dim warm room above.
  vec3 c = mix(vec3(.085,.04,.035), vec3(.07,.06,.06), smoothstep(-.35, .2, d.y));
  c += vec3(.30,.26,.21) * smoothstep(-.1, 1., d.y);
  c += vec3(4.6,4.2,3.6) * softbox(d, normalize(vec3(-.45,.9,.05)), vec2(.5,.26), b);
  c += vec3(3.8,4.0,4.4) * softbox(d, normalize(vec3(-.92,.28,.3)), vec2(.14,.8), b);
  c += vec3(4.4,3.3,2.0) * softbox(d, normalize(vec3(.9,.3,.32)), vec2(.2,.7), b);
  c += vec3(1.3,1.2,1.0) * softbox(d, normalize(vec3(.15,.6,.8)), vec2(.8,.08), b);
  c += vec3(3.0,2.8,2.5) * softbox(d, normalize(vec3(.25,.55,-.8)), vec2(.7,.12), b);
  // Broad, dim light from the viewer's side: above, and low across the table.
  c += vec3(.72,.64,.52) * softbox(d, normalize(vec3(0.,.75,.65)), vec2(.9,.5), b + .25);
  c += vec3(.85,.62,.42) * softbox(d, normalize(vec3(0.,-.5,.86)), vec2(1.2,.35), b + .2);
  return c;
}
vec3 around(vec3 n){ return mix(vec3(.10,.05,.05), vec3(.62,.56,.50), n.y * .5 + .5); }

float shadow(){
  if (uShadows < .5) return 1.;
  vec3 p = vShade.xyz / vShade.w * .5 + .5;
  if (any(lessThan(p, vec3(0))) || any(greaterThan(p, vec3(1)))) return 1.;
  float s = 0.; float t = 1.4 / float(textureSize(uShadow, 0).x);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShadow, vec3(p.xy + vec2(x,y) * t, p.z - .0012));
  return s / 9.;
}
float shine(float NoH, float rough){ float a = rough*rough; float a2 = a*a + 1e-4; float d = NoH*NoH*(a2-1.)+1.; return a2 / (3.1416*d*d); }

void main(){
  vec3 N = normalize(vNormal), V = normalize(uEye - vPos), base = uColor;
  float rough = uRough, metal = uMetal, open = vOpen, polish = 1.;
  if (uKind == 1) {
    N = normalize(N + noise3(vLocal * 90.) * .34 + noise3(vLocal * 7.) * .14);
    base *= .82 + .36 * noise(vLocal * 2.2);
  } else if (uKind == 2) {
    vec3 p = abs(vLocalN.x) > .6 ? vLocal.zyx : vLocal;
    float n = noise(vec3(p.x * .5, p.y * 2.2, p.z * 2.2));
    float g = .5 + .5 * sin((p.y * 1.4 + p.z + n * 1.7) * 11.);
    base *= mix(.5, 1.35, g * .7 + .3 * noise(vec3(p.x * 2., p.y * 60., p.z * 60.)));
  } else if (uKind == 3) {
    N = normalize(N + noise3(vLocal * 26.) * .5);
  } else if (uKind == 4) {
    base *= pow(texture(uTexture, vUv).rgb, vec3(2.2));
  } else if (uKind == 7) {
    // Cut into the metal and blackened: the texture is its height.
    N = normalize(N + noise3(vLocal * 2.6) * .06 + noise3(vLocal * vec3(4., 170., 4.)) * .05);
    float h = texture(uTexture, vUv).r;
    vec2 slope = vec2(texture(uTexture, vUv + dFdx(vUv)).r, texture(uTexture, vUv + dFdy(vUv)).r) - h;
    vec3 sx = dFdx(vPos), sy = dFdy(vPos), r1 = cross(sy, N), r2 = cross(N, sx);
    float det = dot(sx, r1);
    N = normalize(abs(det) * N - .02 * sign(det) * (slope.x * r1 + slope.y * r2));
    float cut = 1. - smoothstep(.25, .7, h);
    base = mix(base, vec3(.002), cut);
    metal = mix(metal, 0., cut);
    rough = mix(rough, .7, cut);
    polish = 1. - .93 * cut;
  } else if (uKind == 6) {
    // An icon in gold, its white parts in silver, on an enamel field.
    vec3 t = texture(uTexture, vUv).rgb;
    vec2 tilt = t.rg * 2. - 1.;
    N = normalize(mat3(uModel) * vec3(tilt, sqrt(max(1. - dot(tilt, tilt), .05))));
    float raised = smoothstep(.12, .4, t.b);
    N = normalize(N + noise3(vLocal * 60.) * .1 * (1. - raised));
    base = mix(base * 1.2 + .01, mix(vec3(1.,.72,.3), vec3(.93,.93,.95), smoothstep(.6, .95, t.b)), raised);
    metal = mix(uMetal, 1., raised);
  } else if (uMetal > .5) {
    // Fine wear, so light doesn't slide over it perfectly.
    N = normalize(N + noise3(vLocal * 2.6) * .10 + noise3(vLocal * 9.) * .025 + noise3(vLocal * vec3(150., 6., 150.)) * .02);
    rough += .08 * noise(vLocal * 14.);
  }
  float NoV = max(dot(N, V), .02);
  vec3 R = reflect(-V, N), F0 = mix(vec3(.04), base, metal);
  // How much a surface mirrors its surroundings (Karis' approximation).
  vec4 r = rough * vec4(-1.,-.0275,-.572,.022) + vec4(1.,.0425,1.04,-.04);
  float a004 = min(r.x*r.x, exp2(-9.28*NoV)) * r.x + r.y;
  vec2 ab = vec2(-1.04,1.04) * a004 + r.zw;
  vec3 mirror = (F0 * ab.x + ab.y) * polish;

  vec3 sunColor = vec3(2.5,2.3,2.0);
  float NoL = max(dot(N, uSun), 0.), sh = shadow();
  float NoH = max(dot(N, normalize(uSun + V)), 0.);
  vec3 diffuse = base * (1. - metal);
  vec3 lit = diffuse * (around(N) * open + sunColor * NoL * sh * .55);
  lit += studio(R, rough) * mirror * mix(.35, 1., open) * mix(.72, 1., sh);
  lit += sunColor * mirror * min(shine(NoH, max(rough, .12)), 8.) * NoL * sh * .25;
  // The little lamp.
  vec3 toLamp = uLamp - vPos; float far = dot(toLamp, toLamp); vec3 L = toLamp / sqrt(far);
  float glow = uLampPower / (1. + far * .5) * max(dot(N, L), 0.);
  lit += vec3(1.,.86,.62) * glow * (diffuse + mirror * min(shine(max(dot(N, normalize(L+V)),0.), max(rough,.2)), 6.) * .5);
  if (uKind == 1) {
    // Velvet catches the light at its edges.
    float edge = pow(1. - NoV, 2.6);
    lit = diffuse * (around(N) * open * .55 + sunColor * NoL * mix(.12, 1., sh) * .62) + vec3(1.,.86,.62) * glow * diffuse;
    lit += vec3(.80,.06,.10) * edge * (.16 * open + .75 * max(dot(N, uSun), 0.) * mix(.25, 1., sh));
  }
  if (uCoat > 0.) lit += uCoat * (.04 + .96 * pow(1. - max(dot(normalize(vNormal), V), 0.), 5.)) * studio(reflect(-V, normalize(vNormal)), .06);

  // Film-like contrast (ACES), then screen brightness.
  lit *= .92;
  lit = clamp((lit*(2.51*lit+.03))/(lit*(2.43*lit+.59)+.14), 0., 1.);
  float alpha = 1.;
  // The table only shows the shadows on it.
  if (uKind == 5) { alpha = (1. - sh) * .6 * (1. - smoothstep(.3, .8, length(vUv))); lit = vec3(0.); }
  color = vec4(pow(lit, vec3(1./2.2)) * alpha, alpha);
}`;

const FLAT_VERTEX = `#version 300 es
void main(){ gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
const FLAT_FRAGMENT = `#version 300 es
precision highp float; uniform float uVeil; out vec4 color; void main(){ color = vec4(vec3(.02,.004,.008) * uVeil, uVeil); }`;
const DEPTH_FRAGMENT = `#version 300 es
precision highp float; void main(){}`;

export class Renderer {
  private gl: WebGL2RenderingContext;
  private main: Program;
  private depth: Program;
  private flat: Program;
  private shadowMap: WebGLTexture;
  private shadowBuffer: WebGLFramebuffer;
  private empty: WebGLVertexArrayObject;
  private light: Mat4;
  private sun: Vec3;

  /** `sun` is the way to the lamp; `reach` how far from the middle things cast shadows. Throws where WebGL2 is missing. */
  constructor(
    private canvas: HTMLCanvasElement,
    sun: Vec3,
    reach: number,
    private shadowSize = 2048,
  ) {
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("WebGL2 is not available.");
    this.gl = gl;
    this.sun = norm(sun);
    this.light = multiply(orthographic(reach, 0.1, reach * 4), viewMatrix(mul(this.sun, reach * 2), basisOf(mul(this.sun, -1))));
    this.main = new Program(gl, VERTEX, FRAGMENT);
    this.depth = new Program(gl, VERTEX, DEPTH_FRAGMENT);
    this.flat = new Program(gl, FLAT_VERTEX, FLAT_FRAGMENT);
    this.empty = gl.createVertexArray();

    this.shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowBuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  mesh(shape: Shape): Mesh {
    const { gl } = this;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shape.points), gl.STATIC_DRAW);
    let offset = 0;
    [3, 3, 2, 1].forEach((size, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, offset * 4);
      offset += size;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(shape.triangles), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: shape.triangles.length };
  }

  /** A picture to print on a surface; pass a texture to replace what it shows. */
  texture(image: HTMLCanvasElement, into: WebGLTexture = this.gl.createTexture()): WebGLTexture {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, into);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return into;
  }

  draw(frame: Frame) {
    const { gl } = this;
    // What the lamp can see, for shadows.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(2, 4);
    gl.useProgram(this.depth.id);
    gl.uniformMatrix4fv(this.depth.at("uCamera"), false, this.light);
    for (const d of frame.draws) {
      if (d.material.kind === FLOOR) continue;
      gl.uniformMatrix4fv(this.depth.at("uModel"), false, d.at);
      this.go(d.mesh);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.BLEND);
    this.pass(frame, frame.draws, true);
    if (frame.veil <= 0 && frame.held.length === 0) return;
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(this.flat.id);
    gl.uniform1f(this.flat.at("uVeil"), frame.veil);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.pass(frame, frame.held, false);
  }

  private pass(frame: Frame, draws: Draw[], shadows: boolean) {
    const { gl, main } = this;
    gl.useProgram(main.id);
    gl.uniformMatrix4fv(main.at("uCamera"), false, frame.camera);
    gl.uniformMatrix4fv(main.at("uLight"), false, this.light);
    gl.uniform3fv(main.at("uEye"), frame.eye);
    gl.uniform3fv(main.at("uSun"), this.sun);
    gl.uniform3fv(main.at("uLamp"), frame.lamp);
    gl.uniform1f(main.at("uLampPower"), frame.lampPower);
    gl.uniform1f(main.at("uShadows"), shadows ? 1 : 0);
    gl.uniform1i(main.at("uShadow"), 0);
    gl.uniform1i(main.at("uTexture"), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.activeTexture(gl.TEXTURE1);
    for (const { mesh, material: m, at } of draws) {
      gl.bindTexture(gl.TEXTURE_2D, m.texture ?? null);
      gl.uniformMatrix4fv(main.at("uModel"), false, at);
      gl.uniform3fv(main.at("uColor"), m.color);
      gl.uniform1f(main.at("uMetal"), m.metal);
      gl.uniform1f(main.at("uRough"), m.rough);
      gl.uniform1f(main.at("uCoat"), m.coat ?? 0);
      gl.uniform1i(main.at("uKind"), m.kind ?? 0);
      this.go(mesh);
    }
  }

  private go(mesh: Mesh) {
    this.gl.bindVertexArray(mesh.vao);
    this.gl.drawElements(this.gl.TRIANGLES, mesh.count, this.gl.UNSIGNED_INT, 0);
  }

  /** Hands everything back to the graphics card. */
  stop() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}

class Program {
  readonly id: WebGLProgram;
  private places = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private gl: WebGL2RenderingContext,
    vertex: string,
    fragment: string,
  ) {
    this.id = gl.createProgram();
    const parts = ([[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const).map(([kind, source]) => {
      const shader = gl.createShader(kind);
      if (!shader) throw new Error("WebGL is gone.");
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.id, shader);
      return shader;
    });
    gl.linkProgram(this.id);
    if (!gl.getProgramParameter(this.id, gl.LINK_STATUS)) {
      throw new Error(`Shader: ${parts.map((s) => gl.getShaderInfoLog(s)).join(" ")} ${gl.getProgramInfoLog(this.id)}`);
    }
  }

  at(name: string): WebGLUniformLocation | null {
    let place = this.places.get(name);
    if (place === undefined) this.places.set(name, (place = this.gl.getUniformLocation(this.id, name)));
    return place;
  }
}
