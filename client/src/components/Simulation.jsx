import React, { useEffect, useRef } from 'react';
import p5 from 'p5';
import { positionAtGlbb } from '../physics/glbb.js';
import { positionAtParabola, sampleParabola } from '../physics/parabola.js';

const CANVAS_HEIGHT = 300;
const SIDE_PADDING = 48;

function drawArrow(p, x1, y1, x2, y2, color, label) {
  p.stroke(color);
  p.strokeWeight(3);
  p.line(x1, y1, x2, y2);
  const angle = Math.atan2(y2 - y1, x2 - x1);
  p.line(x2, y2, x2 - 9 * Math.cos(angle - 0.45), y2 - 9 * Math.sin(angle - 0.45));
  p.line(x2, y2, x2 - 9 * Math.cos(angle + 0.45), y2 - 9 * Math.sin(angle + 0.45));
  p.noStroke();
  p.fill(color);
  p.textSize(12);
  p.text(label, x2 + 5, y2 - 6);
}

function drawObject(p, x, y, color, label) {
  p.noStroke();
  p.fill(color);
  p.rect(x - 20, y - 16, 40, 24, 8);
  p.fill('#282828');
  p.circle(x - 12, y + 10, 10);
  p.circle(x + 12, y + 10, 10);
  p.fill('#252525');
  p.textSize(11);
  p.text(label, x - 24, y + 34);
}

function mapPosition(position, min, max, width) {
  const span = Math.max(max - min, 1);
  return SIDE_PADDING + (position - min) / span * (width - SIDE_PADDING * 2);
}

function sampleGlbbPositions(result, count = 41) {
  const times = Array.from({ length: count }, (_, index) => result.actualTime * index / (count - 1));
  if (result.zeroVelocityTime !== null) times.push(result.zeroVelocityTime);
  return [...new Set(times)].sort((a, b) => a - b).map((time) => ({
    time,
    position: positionAtGlbb(result, time),
  }));
}

function drawLinearMotion(p, samples, positionAt, elapsed, laneY, width, label, color, sharedDomain) {
  const positions = samples.map((sample) => sample.position);
  const minPosition = sharedDomain ? sharedDomain.min : Math.min(0, ...positions);
  const maxPosition = sharedDomain ? sharedDomain.max : Math.max(0, ...positions);
  p.stroke('#d5d5ce');
  p.strokeWeight(2);
  p.line(SIDE_PADDING, laneY, width - SIDE_PADDING, laneY);
  for (let x = SIDE_PADDING + 8; x < width - SIDE_PADDING; x += 38) {
    p.stroke('#cfcfc7');
    p.line(x, laneY - 5, x, laneY + 5);
  }
  p.noFill();
  p.stroke(color);
  p.strokeWeight(3);
  p.beginShape();
  samples.forEach((sample) => {
    p.vertex(mapPosition(sample.position, minPosition, maxPosition, width), laneY - 8);
  });
  p.endShape();
  const position = positionAt(elapsed);
  const objectX = mapPosition(position, minPosition, maxPosition, width);
  drawObject(p, objectX, laneY - 14, color, label);
  p.noStroke();
  p.fill('#686861');
  p.textSize(11);
  p.text(`x = ${position.toFixed(2)} m`, SIDE_PADDING, laneY + 54);
}

function drawParabola(p, result, elapsed, width, height) {
  const samples = sampleParabola(result, 61);
  const scale = Math.min(
    (width - SIDE_PADDING * 2) / Math.max(result.range, 1),
    (height - 72) / Math.max(result.maxHeight, result.h0, 1),
  );
  const originX = SIDE_PADDING;
  const groundY = height - 34;
  const toScreen = ({ x, y }) => ({ x: originX + x * scale, y: groundY - y * scale });

  p.stroke('#a7a79e');
  p.strokeWeight(2);
  p.line(originX, groundY, width - 18, groundY);
  p.line(originX, groundY, originX, 20);
  p.noFill();
  p.stroke('#7868f4');
  p.strokeWeight(3);
  p.beginShape();
  samples.forEach((point) => {
    const mapped = toScreen(point);
    p.vertex(mapped.x, mapped.y);
  });
  p.endShape();

  const point = toScreen(positionAtParabola(result, elapsed));
  drawObject(p, point.x, point.y, '#eaff61', 'Bola');
  const state = positionAtParabola(result, elapsed);
  const velocityScale = 1.4;
  drawArrow(p, point.x, point.y, point.x + state.vx * velocityScale, point.y - state.vy * velocityScale, '#7868f4', 'vₓ');
  drawArrow(p, point.x, point.y, point.x, point.y - state.vy * velocityScale, '#bd58d9', 'vᵧ');
  p.noStroke();
  p.fill('#686861');
  p.textSize(11);
  p.text(`x = ${state.x.toFixed(2)} m`, originX + 8, groundY + 22);
  p.text(`y = ${state.y.toFixed(2)} m`, originX + 8, groundY + 38);
}

export default function Simulation({ mode, glb, glbb, parabola, elapsed, comparison = false }) {
  const host = useRef(null);
  const scene = useRef(null);
  scene.current = { mode, glb, glbb, parabola, elapsed, comparison };

  useEffect(() => {
    if (!host.current) return undefined;
    const sketch = (p) => {
      p.setup = () => {
        const width = Math.max(320, host.current.clientWidth);
        p.createCanvas(width, CANVAS_HEIGHT).parent(host.current);
        p.frameRate(30);
      };

      p.draw = () => {
        const current = scene.current;
        const width = p.width;
        p.background('#fbfbf8');
        p.noStroke();
        p.fill('#77776f');
        p.textSize(12);
        p.text('Lintasan dan posisi benda (satuan SI)', SIDE_PADDING, 22);

        if (current.mode === 'parabola') {
          drawParabola(p, current.parabola, current.elapsed, width, p.height);
          return;
        }

        if (current.comparison && current.mode === 'glbb') {
          const glbSamples = Array.from({ length: 41 }, (_, index) => {
            const time = current.glbb.requestedTime * index / 40;
            return { position: current.glbb.x0 + current.glbb.v0 * time };
          });
          const glbbSamples = sampleGlbbPositions(current.glbb);
          const allPositions = [...glbSamples, ...glbbSamples].map((sample) => sample.position);
          const sharedDomain = {
            min: Math.min(0, ...allPositions),
            max: Math.max(0, ...allPositions),
          };
          drawLinearMotion(
            p,
            glbSamples,
            (time) => current.glbb.x0 + current.glbb.v0 * Math.min(time, current.glbb.requestedTime),
            current.elapsed,
            102,
            width,
            'GLB',
            '#7868f4',
            sharedDomain,
          );
          drawLinearMotion(
            p,
            glbbSamples,
            (time) => positionAtGlbb(current.glbb, time),
            current.elapsed,
            218,
            width,
            'GLBB',
            '#a6b926',
            sharedDomain,
          );
          return;
        }

        if (current.mode === 'glb') {
          const samples = Array.from({ length: 41 }, (_, index) => {
            const time = current.glb.t * index / 40;
            return { position: current.glb.x0 + current.glb.v * time };
          });
          drawLinearMotion(
            p,
            samples,
            (time) => current.glb.x0 + current.glb.v * Math.min(time, current.glb.t),
            current.elapsed,
            150,
            width,
            'Benda',
            '#7868f4',
          );
          return;
        }

        const samples = sampleGlbbPositions(current.glbb);
        drawLinearMotion(
          p,
          samples,
          (time) => positionAtGlbb(current.glbb, time),
          current.elapsed,
          150,
          width,
          'Benda',
          '#a6b926',
        );
        if (current.glbb.zeroVelocityPosition !== null) {
          const positions = samples.map((sample) => sample.position);
          const x = mapPosition(
            current.glbb.zeroVelocityPosition,
            Math.min(0, ...positions),
            Math.max(0, ...positions),
            width,
          );
          p.stroke('#bd58d9');
          p.strokeWeight(2);
          p.line(x, 104, x, 178);
          p.noStroke();
          p.fill('#7868f4');
          p.textSize(10);
          p.text(`v = 0 @ ${current.glbb.zeroVelocityTime.toFixed(2)} s`, x + 5, 96);
        }
      };

      p.windowResized = () => {
        if (host.current) p.resizeCanvas(Math.max(320, host.current.clientWidth), CANVAS_HEIGHT);
      };
    };

    const instance = new p5(sketch);
    return () => instance.remove();
  }, []);

  return <div className="simulation-canvas" ref={host} role="img" aria-label="Animasi posisi benda berdasarkan hasil perhitungan fisika" />;
}
