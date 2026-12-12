// Keyboard and click input. Emits intents; main.js owns the rules.
const KEY_DIRECTIONS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowRight: [1, 0], KeyD: [1, 0],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
};

export function bindInput(canvas, handlers) {
  window.addEventListener("keydown", (event) => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) { event.preventDefault(); handlers.onMove(dir[0], dir[1]); return; }
    if (event.code === "KeyP" || event.code === "Escape") handlers.onPause();
    else if (event.code === "KeyR") handlers.onRestart();
    else if (event.code === "KeyM") handlers.onMute();
    else if (event.code === "Enter" || event.code === "Space") handlers.onConfirm();
  });

  canvas.addEventListener("pointerdown", (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    handlers.onPick(x, y);
  });
}
