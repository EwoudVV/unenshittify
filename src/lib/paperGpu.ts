// Shared single-context WebGL2 fragment-shader renderer for procedural paper textures.
// Reuses one offscreen WebGL2 canvas across all paper components and returns null / ''
// when WebGL2 is unavailable so callers cleanly fall back to the CPU generator.

export interface GpuFoldSpec {
	kx: number;
	ky: number;
	offset: number;
	normX: number;
	normY: number;
	scale: number;
	sharpness: number;
	bevel: number;
	amp: number;
	flip: number;
	env: { g: Float32Array };
}

export interface GpuPaperFields {
	warpCoarseX: { g: Float32Array };
	warpCoarseY: { g: Float32Array };
	warpMidX: { g: Float32Array };
	warpMidY: { g: Float32Array };
	toothCoarse: { g: Float32Array };
	toothFiber: { g: Float32Array };
	folds: readonly GpuFoldSpec[];
}

const VERT_SRC = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
	vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
	gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HASH_GRAIN_GLSL = `
float hashGrain(vec2 coord, float seed) {
	uint x = uint(coord.x);
	uint y = uint(coord.y);
	uint s = uint(int(seed));
	uint h = x * 374761393u + y * 668265263u + s * 1442695041u;
	h = (h ^ (h >> 13u)) * 1274126177u;
	h = h ^ (h >> 16u);
	return float(h & 0xffffffu) / 16777216.0;
}
`;

const SAMPLE_PERIODIC_GLSL = `
float quintic(float t) {
	return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float sampleR(sampler2D tex, int gx, int gy, int yBase, vec2 uv) {
	vec2 f = vec2(uv.x * float(gx), uv.y * float(gy));
	ivec2 sz = ivec2(gx, gy);
	ivec2 i0 = ivec2(floor(f)) % sz;
	ivec2 i1 = (i0 + 1) % sz;
	vec2 t = fract(f);
	float ux = quintic(t.x);
	float uy = quintic(t.y);
	float v00 = texelFetch(tex, ivec2(i0.x, i0.y + yBase), 0).r * 2.0 - 1.0;
	float v10 = texelFetch(tex, ivec2(i1.x, i0.y + yBase), 0).r * 2.0 - 1.0;
	float v01 = texelFetch(tex, ivec2(i0.x, i1.y + yBase), 0).r * 2.0 - 1.0;
	float v11 = texelFetch(tex, ivec2(i1.x, i1.y + yBase), 0).r * 2.0 - 1.0;
	return mix(mix(v00, v10, ux), mix(v01, v11, ux), uy);
}
`;

const CRUMPLE_FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uCoarse;
uniform sampler2D uMid;
uniform sampler2D uToothC;
uniform sampler2D uToothF;
uniform sampler2D uEnv;

uniform float uSeed;
uniform int uFoldCount;
uniform vec4 uFoldA[12];
uniform vec4 uFoldB[12];
uniform vec2 uFoldC[12];

${SAMPLE_PERIODIC_GLSL}

vec2 sampleRG(sampler2D tex, int gx, int gy, vec2 uv) {
	vec2 f = vec2(uv.x * float(gx), uv.y * float(gy));
	ivec2 sz = ivec2(gx, gy);
	ivec2 i0 = ivec2(floor(f)) % sz;
	ivec2 i1 = (i0 + 1) % sz;
	vec2 t = fract(f);
	float ux = quintic(t.x);
	float uy = quintic(t.y);
	vec2 v00 = texelFetch(tex, i0, 0).rg * 2.0 - 1.0;
	vec2 v10 = texelFetch(tex, ivec2(i1.x, i0.y), 0).rg * 2.0 - 1.0;
	vec2 v01 = texelFetch(tex, ivec2(i0.x, i1.y), 0).rg * 2.0 - 1.0;
	vec2 v11 = texelFetch(tex, i1, 0).rg * 2.0 - 1.0;
	return mix(mix(v00, v10, ux), mix(v01, v11, ux), uy);
}

${HASH_GRAIN_GLSL}

void main() {
	vec2 wc = sampleRG(uCoarse, 4, 5, vUv);
	vec2 wm = sampleRG(uMid, 12, 15, vUv);
	float u = vUv.x + wc.x * 0.052 + wm.x * 0.01;
	float v = vUv.y + wc.y * 0.044 + wm.y * 0.008;

	const float lx = -0.68;
	const float ly = -0.73;
	float foldVal = 0.0;

	for (int k = 0; k < 12; k++) {
		if (k >= uFoldCount) break;
		vec4 fa = uFoldA[k];
		float phase = fract(fa.x * u + fa.y * v + fa.z);
		float sd = (phase >= 0.5 ? phase - 1.0 : phase) * fa.w;
		float absD = abs(sd);
		if (absD > 0.24) continue;

		float envVal = sampleR(uEnv, 3, 4, k * 4, vUv);
		float t = clamp((envVal + 0.35) * 1.15, 0.0, 1.0);
		float strength = t * t * (3.0 - 2.0 * t);
		if (strength <= 0.01) continue;

		vec4 fb = uFoldB[k];
		vec2 fc = uFoldC[k];
		float eSharp = exp(-absD * fb.z);
		float eBevel = exp(-absD * fb.w);
		float ridge = eSharp * 0.58 * fc.y;
		float signD = sd >= 0.0 ? 1.0 : -1.0;
		float lit = (fb.x * lx + fb.y * ly) * signD * fc.y;
		float slope = (eBevel - eSharp) * lit * 0.9;
		foldVal += (ridge + slope) * fc.x * strength;
	}

	float grainBase =
		sampleR(uToothC, 48, 60, 0, vUv) * 0.032 +
		sampleR(uToothF, 96, 60, 0, vUv) * 0.034;

	float rand = hashGrain(gl_FragCoord.xy, uSeed);
	float sig = foldVal + grainBase + (rand - 0.5) * 0.145;

	if (sig >= 0.0) {
		float a = min(44.0, floor(sig * 140.0 + 0.5)) / 255.0;
		fragColor = vec4(1.0, 1.0, 1.0, a);
	} else {
		float a = min(40.0, floor(-sig * 130.0 + 0.5)) / 255.0;
		fragColor = vec4(0.0, 0.0, 0.0, a);
	}
}`;

const COTTON_FRAG_SRC = `#version 300 es
precision highp float;
precision highp int;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uSoft;
uniform float uSeed;
uniform float uDark;

${SAMPLE_PERIODIC_GLSL}
${HASH_GRAIN_GLSL}

void main() {
	float soft = sampleR(uSoft, 16, 16, 0, vUv);
	float rand = hashGrain(gl_FragCoord.xy, uSeed);
	float v = soft * 0.35 + (rand - 0.5) * 0.85;

	if (v >= 0.0) {
		float maxA = uDark > 0.5 ? 4.0 : 22.0;
		float scaleA = uDark > 0.5 ? 5.0 : 20.0;
		float a = min(maxA, floor(v * scaleA + 0.5)) / 255.0;
		fragColor = vec4(1.0, 1.0, 1.0, a);
	} else {
		float maxA = uDark > 0.5 ? 24.0 : 18.0;
		float scaleA = uDark > 0.5 ? 24.0 : 16.0;
		float a = min(maxA, floor(-v * scaleA + 0.5)) / 255.0;
		fragColor = vec4(0.0, 0.0, 0.0, a);
	}
}`;

interface GpuPipeline {
	canvas: HTMLCanvasElement;
	gl: WebGL2RenderingContext;
	vao: WebGLVertexArrayObject;
	crumpleProgram: WebGLProgram;
	texCoarse: WebGLTexture;
	texMid: WebGLTexture;
	texToothC: WebGLTexture;
	texToothF: WebGLTexture;
	texEnv: WebGLTexture;
	uSeed: WebGLUniformLocation | null;
	uFoldCount: WebGLUniformLocation | null;
	uFoldA: WebGLUniformLocation | null;
	uFoldB: WebGLUniformLocation | null;
	uFoldC: WebGLUniformLocation | null;
	cottonProgram: WebGLProgram | null;
	texSoft: WebGLTexture | null;
	uCottonSeed: WebGLUniformLocation | null;
	uCottonDark: WebGLUniformLocation | null;
}

let gpu: GpuPipeline | null = null;
let gpuDisabled = false;

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
	const sh = gl.createShader(type);
	if (!sh) return null;
	gl.shaderSource(sh, src);
	gl.compileShader(sh);
	if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
		gl.deleteShader(sh);
		return null;
	}
	return sh;
}

function createProgram(
	gl: WebGL2RenderingContext,
	vertSrc: string,
	fragSrc: string
): WebGLProgram | null {
	const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
	const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
	const program = vs && fs ? gl.createProgram() : null;
	if (!vs || !fs || !program) {
		if (vs) gl.deleteShader(vs);
		if (fs) gl.deleteShader(fs);
		if (program) gl.deleteProgram(program);
		return null;
	}

	gl.attachShader(program, vs);
	gl.attachShader(program, fs);
	gl.bindAttribLocation(program, 0, 'aPos');
	gl.linkProgram(program);
	gl.deleteShader(vs);
	gl.deleteShader(fs);
	if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
		gl.deleteProgram(program);
		return null;
	}
	return program;
}

function createNearestTexture(gl: WebGL2RenderingContext): WebGLTexture | null {
	const tex = gl.createTexture();
	if (!tex) return null;
	gl.bindTexture(gl.TEXTURE_2D, tex);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
	gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
	return tex;
}

function initGpuPipeline(): GpuPipeline | null {
	if (
		gpuDisabled ||
		typeof document === 'undefined' ||
		typeof WebGL2RenderingContext === 'undefined'
	) {
		return null;
	}
	if (gpu && !gpu.gl.isContextLost()) return gpu;
	gpu = null;

	const canvas = document.createElement('canvas');
	const gl = canvas.getContext('webgl2', {
		alpha: true,
		premultipliedAlpha: false,
		preserveDrawingBuffer: true,
		antialias: false,
		depth: false,
		stencil: false
	});
	if (!gl) {
		gpuDisabled = true;
		return null;
	}

	const crumpleProgram = createProgram(gl, VERT_SRC, CRUMPLE_FRAG_SRC);
	if (!crumpleProgram) {
		gpuDisabled = true;
		return null;
	}

	const vao = gl.createVertexArray();
	const vbo = gl.createBuffer();
	const texCoarse = createNearestTexture(gl);
	const texMid = createNearestTexture(gl);
	const texToothC = createNearestTexture(gl);
	const texToothF = createNearestTexture(gl);
	const texEnv = createNearestTexture(gl);
	if (!vao || !vbo || !texCoarse || !texMid || !texToothC || !texToothF || !texEnv) {
		gpuDisabled = true;
		return null;
	}

	gl.bindVertexArray(vao);
	gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
	gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
	gl.enableVertexAttribArray(0);
	gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

	gl.useProgram(crumpleProgram);
	gl.uniform1i(gl.getUniformLocation(crumpleProgram, 'uCoarse'), 0);
	gl.uniform1i(gl.getUniformLocation(crumpleProgram, 'uMid'), 1);
	gl.uniform1i(gl.getUniformLocation(crumpleProgram, 'uToothC'), 2);
	gl.uniform1i(gl.getUniformLocation(crumpleProgram, 'uToothF'), 3);
	gl.uniform1i(gl.getUniformLocation(crumpleProgram, 'uEnv'), 4);
	gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
	gl.disable(gl.BLEND);

	gpu = {
		canvas,
		gl,
		vao,
		crumpleProgram,
		texCoarse,
		texMid,
		texToothC,
		texToothF,
		texEnv,
		uSeed: gl.getUniformLocation(crumpleProgram, 'uSeed'),
		uFoldCount: gl.getUniformLocation(crumpleProgram, 'uFoldCount'),
		uFoldA: gl.getUniformLocation(crumpleProgram, 'uFoldA'),
		uFoldB: gl.getUniformLocation(crumpleProgram, 'uFoldB'),
		uFoldC: gl.getUniformLocation(crumpleProgram, 'uFoldC'),
		cottonProgram: null,
		texSoft: null,
		uCottonSeed: null,
		uCottonDark: null
	};
	return gpu;
}

function encodeR8(src: Float32Array): Uint8Array {
	const out = new Uint8Array(src.length);
	for (let i = 0; i < src.length; i++) {
		out[i] = Math.max(0, Math.min(255, Math.round((src[i] * 0.5 + 0.5) * 255)));
	}
	return out;
}

function encodeRG8(srcX: Float32Array, srcY: Float32Array): Uint8Array {
	const out = new Uint8Array(srcX.length * 2);
	for (let i = 0; i < srcX.length; i++) {
		out[i * 2] = Math.max(0, Math.min(255, Math.round((srcX[i] * 0.5 + 0.5) * 255)));
		out[i * 2 + 1] = Math.max(0, Math.min(255, Math.round((srcY[i] * 0.5 + 0.5) * 255)));
	}
	return out;
}

/**
 * Render a seamless crumpled paper overlay onto the shared WebGL2 canvas.
 * Callers must copy/use the returned canvas synchronously during the current task.
 */
export function renderCrumpledPaperGpuCanvas(
	w: number,
	h: number,
	seed: number,
	fields: GpuPaperFields
): HTMLCanvasElement | null {
	try {
		const ctx = initGpuPipeline();
		if (!ctx) return null;
		const { canvas, gl } = ctx;

		if (canvas.width !== w) canvas.width = w;
		if (canvas.height !== h) canvas.height = h;
		gl.viewport(0, 0, w, h);
		gl.useProgram(ctx.crumpleProgram);
		gl.bindVertexArray(ctx.vao);

		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texCoarse);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RG8,
			4,
			5,
			0,
			gl.RG,
			gl.UNSIGNED_BYTE,
			encodeRG8(fields.warpCoarseX.g, fields.warpCoarseY.g)
		);

		gl.activeTexture(gl.TEXTURE1);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texMid);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.RG8,
			12,
			15,
			0,
			gl.RG,
			gl.UNSIGNED_BYTE,
			encodeRG8(fields.warpMidX.g, fields.warpMidY.g)
		);

		gl.activeTexture(gl.TEXTURE2);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texToothC);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.R8,
			48,
			60,
			0,
			gl.RED,
			gl.UNSIGNED_BYTE,
			encodeR8(fields.toothCoarse.g)
		);

		gl.activeTexture(gl.TEXTURE3);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texToothF);
		gl.texImage2D(
			gl.TEXTURE_2D,
			0,
			gl.R8,
			96,
			60,
			0,
			gl.RED,
			gl.UNSIGNED_BYTE,
			encodeR8(fields.toothFiber.g)
		);

		const foldCount = Math.min(12, fields.folds.length);
		const foldA = new Float32Array(48);
		const foldB = new Float32Array(48);
		const foldC = new Float32Array(24);
		const envData = new Uint8Array(12 * 12);

		for (let k = 0; k < foldCount; k++) {
			const f = fields.folds[k];
			foldA[k * 4] = f.kx;
			foldA[k * 4 + 1] = f.ky;
			foldA[k * 4 + 2] = f.offset;
			foldA[k * 4 + 3] = f.scale;
			foldB[k * 4] = f.normX;
			foldB[k * 4 + 1] = f.normY;
			foldB[k * 4 + 2] = f.sharpness;
			foldB[k * 4 + 3] = f.bevel;
			foldC[k * 2] = f.amp;
			foldC[k * 2 + 1] = f.flip;
			envData.set(encodeR8(f.env.g), k * 12);
		}

		gl.activeTexture(gl.TEXTURE4);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texEnv);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 3, 48, 0, gl.RED, gl.UNSIGNED_BYTE, envData);

		gl.uniform1f(ctx.uSeed, seed);
		gl.uniform1i(ctx.uFoldCount, foldCount);
		gl.uniform4fv(ctx.uFoldA, foldA);
		gl.uniform4fv(ctx.uFoldB, foldB);
		gl.uniform2fv(ctx.uFoldC, foldC);

		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		gl.flush();
		return canvas;
	} catch {
		gpu = null;
		gpuDisabled = true;
		return null;
	}
}

/**
 * Render seamless cotton grain onto the shared WebGL2 canvas.
 * Reuses the exact same WebGL2 context so paper grain stays off CPU loops.
 */
export function renderCottonGrainGpuCanvas(
	size: number,
	seed: number,
	mode: 'light' | 'dark',
	softGrid: Float32Array
): HTMLCanvasElement | null {
	try {
		const ctx = initGpuPipeline();
		if (!ctx) return null;
		const { canvas, gl } = ctx;

		if (!ctx.cottonProgram) {
			const cottonProgram = createProgram(gl, VERT_SRC, COTTON_FRAG_SRC);
			const texSoft = cottonProgram ? createNearestTexture(gl) : null;
			if (!cottonProgram || !texSoft) return null;
			gl.useProgram(cottonProgram);
			gl.uniform1i(gl.getUniformLocation(cottonProgram, 'uSoft'), 0);
			ctx.cottonProgram = cottonProgram;
			ctx.texSoft = texSoft;
			ctx.uCottonSeed = gl.getUniformLocation(cottonProgram, 'uSeed');
			ctx.uCottonDark = gl.getUniformLocation(cottonProgram, 'uDark');
		}

		if (canvas.width !== size) canvas.width = size;
		if (canvas.height !== size) canvas.height = size;
		gl.viewport(0, 0, size, size);
		gl.useProgram(ctx.cottonProgram);
		gl.bindVertexArray(ctx.vao);

		gl.activeTexture(gl.TEXTURE0);
		gl.bindTexture(gl.TEXTURE_2D, ctx.texSoft);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 16, 16, 0, gl.RED, gl.UNSIGNED_BYTE, encodeR8(softGrid));

		gl.uniform1f(ctx.uCottonSeed, seed);
		gl.uniform1f(ctx.uCottonDark, mode === 'dark' ? 1 : 0);

		gl.clearColor(0, 0, 0, 0);
		gl.clear(gl.COLOR_BUFFER_BIT);
		gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
		gl.flush();
		return canvas;
	} catch {
		return null;
	}
}

/**
 * Render a seamless crumpled paper overlay PNG on the shared WebGL2 context.
 * Returns empty string if WebGL2 is unavailable or fails.
 */
export function renderCrumpledPaperGpu(
	w: number,
	h: number,
	seed: number,
	fields: GpuPaperFields
): string {
	return renderCrumpledPaperGpuCanvas(w, h, seed, fields)?.toDataURL('image/png') ?? '';
}
