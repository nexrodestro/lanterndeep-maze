// Keyboard + mouse/touch input. The canvas is letterboxed with object-fit,
// so pointer coordinates are mapped back into the 1280x480 game space.
import { VIEW } from './config.js';
export const KEY_DIRECTIONS = {
  ArrowUp: 'north', KeyW: 'north', ArrowRight: 'east', KeyD: 'east',
  ArrowDown: 'south', KeyS: 'south', ArrowLeft: 'west', KeyA: 'west',
};
export function pointerToGameSpace(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW.width, rect.height / VIEW.height);
  const offsetX = (rect.width - VIEW.width * scale) / 2;
  const offsetY = (rect.height - VIEW.height * scale) / 2;
  return { x: (clientX - rect.left - offsetX) / scale, y: (clientY - rect.top - offsetY) / scale };
}
export function attachInput(canvas, handlers) {
  const held = new Set();
  window.addEventListener('keydown', (event) => {
    if (KEY_DIRECTIONS[event.code]) { held.add(KEY_DIRECTIONS[event.code]); event.preventDefault(); }
    handlers.onKey(event.code);
  });
  window.addEventListener('keyup', (event) => {
    if (KEY_DIRECTIONS[event.code]) held.delete(KEY_DIRECTIONS[event.code]);
  });
  canvas.addEventListener('pointermove', (event) => handlers.onHover(pointerToGameSpace(canvas, event.clientX, event.clientY)));
  canvas.addEventListener('pointerdown', (event) => handlers.onClick(pointerToGameSpace(canvas, event.clientX, event.clientY)));
  return { heldDirection: () => [...held].at(-1) ?? null };
}
