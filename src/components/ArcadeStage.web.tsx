import { createElement, useEffect, useRef } from 'react';
import { mountStage } from './scene.js';

const wall = 'radial-gradient(60% 80% at 66% 40%, #5a2bd6, #1b1050 60%, #0a0b10)';
const floor = 'linear-gradient(#0a0b1000, #0a0b10), repeating-linear-gradient(90deg, #ff3f9e 0 2px, transparent 2px 80px), repeating-linear-gradient(#22e6ff 0 2px, transparent 2px 46px)';

/** Arcade wall, neon floor, the word, and a controller turning in front of it. */
export default function ArcadeStage() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => mountStage(ref.current!), []);
  const div = (style: object, ...kids: unknown[]) => createElement('div', { style: { position: 'absolute', ...style }, 'aria-hidden': true }, ...(kids as []));
  return div({ inset: 0, overflow: 'hidden', background: wall },
    div({ left: '-30%', right: '-30%', bottom: '-26%', height: '62%', background: floor, transform: 'perspective(300px) rotateX(58deg)', transformOrigin: '50% 0' }),
    div({ right: '2%', top: '2%', font: "900 min(25vw, 300px)/0.9 'Arial Black', Impact, system-ui", letterSpacing: '-0.08em', color: '#ff5fb4' }, 'PLAY'),
    createElement('canvas', { ref, style: { position: 'absolute', right: '4%', top: 'max(42%, 50% - 6vw)', height: 'min(540px, 74vw)', aspectRatio: '1', transform: 'translateY(-50%)' } }));
}
