// OWNER: Tirth (apps/web). The painted lane is the fallback and the only GPU texture.
import { useEffect, useRef } from 'react';
import { useApp } from '../../app/Providers';
import { useReducedMotion } from '../motion/useReducedMotion';
import fragment from './lane.frag.glsl?raw';

const vertex = `#version 300 es
out vec2 uv;
// One fullscreen triangle. The fragment shader receives top-left image coordinates.
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(uv * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

function projectLane(canvas: HTMLCanvasElement, image: HTMLImageElement) {
  const gl = canvas.getContext('webgl2', {
    antialias: false, depth: false, stencil: false, powerPreference: 'low-power',
  });
  if (!gl) return;

  const program = gl.createProgram();
  const texture = gl.createTexture();
  const dispose = () => {
    gl.useProgram(null);
    gl.deleteTexture(texture);
    gl.deleteProgram(program);
  };

  try {
    if (!program || !texture) return dispose();
    for (const [kind, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(kind);
      if (!shader) return dispose();
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return dispose();
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (gl.getError() !== gl.NO_ERROR) return dispose();
  } catch {
    return dispose();
  }

  const phase = gl.getUniformLocation(program, 'phase');
  const crop = gl.getUniformLocation(program, 'crop');
  const step = gl.getUniformLocation(program, 'stepOffset');
  return {
    dispose,
    resize(width: number, height: number) {
      const density = Math.min(window.devicePixelRatio, 1.5, Math.sqrt(1_100_000 / (width * height)));
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      gl.viewport(0, 0, canvas.width, canvas.height);
      // Match the fallback's centered object-fit: cover, with a pixel for footfall.
      const fit = Math.min(1344 / (width + 2), 756 / (height + 2));
      gl.uniform2f(crop, width * fit, height * fit);
      return fit;
    },
    draw(progress: number, amplitude: number) {
      const stride = progress * 2 * Math.PI * 34;
      gl.uniform1f(phase, progress);
      gl.uniform2f(step, Math.sin(stride) * .35 * amplitude, Math.sin(2 * stride) * .65 * amplitude);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

interface Props {
  src: string;
  onError: () => void;
  priority?: boolean;
}

export function AnimatedEnvironment({ src, onError, priority }: Props) {
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { litePerf } = useApp();
  const reduced = useReducedMotion();

  useEffect(() => {
    const image = imageRef.current;
    const canvas = canvasRef.current;
    if (!image || !canvas || litePerf || reduced) return;
    if (!window.IntersectionObserver || !window.ResizeObserver) return;

    let lane: ReturnType<typeof projectLane>;
    let frame = 0;
    let last = 0;
    let next = 0;
    let progress = 0;
    let fit = 0;
    let compact = false;
    let visible = false;

    const draw = (time: number) => {
      if (!lane) return;
      frame = requestAnimationFrame(draw);
      if (time < next - 1) return;
      const interval = 1000 / (compact ? 30 : 60);
      next = (next && time - next < interval ? next : time) + interval;
      const dt = last ? time - last : 0;
      last = time;
      // A 15 m block in 54 s (60 s on smaller screens). Ignore long stalls.
      progress = (progress + Math.min(dt, 100) / (compact ? 60_000 : 54_000)) % 1;
      lane.draw(progress, fit * (compact ? .5 : 1));
      if (canvas.style.visibility !== 'visible') canvas.style.visibility = 'visible';
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      last = 0;
      next = 0;
      if (visible && !document.hidden && fit && lane) frame = requestAnimationFrame(draw);
    };
    const resize = () => {
      const { clientWidth: width, clientHeight: height } = canvas;
      if (!lane || !width || !height) return;
      compact = Math.min(width, height) < 600;
      fit = lane.resize(width, height);
      sync();
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      canvas.style.visibility = 'hidden';
      lane?.dispose();
      lane = undefined;
    };
    const start = () => {
      if (lane || !image.naturalWidth) return;
      lane = projectLane(canvas, image);
      resize();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      stop();
    };
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    const sizing = new ResizeObserver(resize);
    intersection.observe(canvas);
    sizing.observe(canvas);
    document.addEventListener('visibilitychange', sync);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', start);
    image.addEventListener('load', start);
    if (image.complete) start();
    return () => {
      stop();
      sizing.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', sync);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', start);
      image.removeEventListener('load', start);
    };
  }, [src, litePerf, reduced]);

  return (
    <div aria-hidden="true" className="pointer-events-none relative h-full w-full select-none overflow-hidden">
      <img
        ref={imageRef}
        src={src}
        alt=""
        width={1344}
        height={756}
        decoding="async"
        fetchPriority={priority ? 'high' : 'auto'}
        onError={onError}
        className="h-full w-full object-cover"
      />
      {!litePerf && !reduced && (
        <canvas ref={canvasRef} className="invisible absolute inset-0 h-full w-full" />
      )}
    </div>
  );
}
