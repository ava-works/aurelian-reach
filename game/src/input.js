// Keyboard and mouse input, gathered into one small state object.
export function makeInput(canvas) {
  const input = {
    keys: new Set(),
    pressed: new Set(),
    mouseX: 0, mouseY: 0, mouseDown: false, clicked: false,
  };
  window.addEventListener("keydown", (event) => {
    const key = event.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
    if (!input.keys.has(key)) input.pressed.add(key);
    input.keys.add(key);
  });
  window.addEventListener("keyup", (event) => {
    input.keys.delete(event.key.toLowerCase());
  });
  canvas.addEventListener("mousemove", (event) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = (event.clientX - rect.left) * (canvas.width / rect.width);
    input.mouseY = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener("mousedown", () => {
    input.mouseDown = true;
    input.clicked = true;
  });
  window.addEventListener("mouseup", () => { input.mouseDown = false; });
  return input;
}
export function moveVector(input) {
  let dx = 0, dy = 0;
  if (input.keys.has("a") || input.keys.has("arrowleft")) dx -= 1;
  if (input.keys.has("d") || input.keys.has("arrowright")) dx += 1;
  if (input.keys.has("w") || input.keys.has("arrowup")) dy -= 1;
  if (input.keys.has("s") || input.keys.has("arrowdown")) dy += 1;
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len, active: dx !== 0 || dy !== 0 };
}
export function consumePress(input, key) {
  if (!input.pressed.has(key)) return false;
  input.pressed.delete(key);
  return true;
}
export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
}
