// 화면 버튼을 게임 캔버스의 키 입력으로 바꾼다.
const frame = document.getElementById('game');
const KEY = { ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown', ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight',
  Space: ' ', ShiftLeft: 'Shift', Enter: 'Enter', Escape: 'Escape', Tab: 'Tab' };

const fingers = new Map();   // pointerId -> 누르고 있는 버튼(없으면 null)
const held = new Map();      // code -> 누른 손가락 수

function send(type, code) {
  const win = frame.contentWindow;
  const canvas = frame.contentDocument && frame.contentDocument.getElementById('canvas');
  if (!canvas) return;
  const key = KEY[code] || code.replace('Key', '').toLowerCase();
  canvas.dispatchEvent(new win.KeyboardEvent(type, { code, key, bubbles: true, cancelable: true,
    shiftKey: code === 'ShiftLeft' && type === 'keydown' }));
}

function press(button, down) {
  if (!button) return;
  const code = button.dataset.key;
  const count = (held.get(code) || 0) + (down ? 1 : -1);
  held.set(code, Math.max(count, 0));
  if (down && count === 1) send('keydown', code);
  if (!down && count === 0) send('keyup', code);
  button.classList.toggle('on', count > 0);
}

// 손가락이 미끄러져 다른 버튼으로 가면 입력도 옮겨 간다.
function move(id, x, y) {
  const under = document.elementFromPoint(x, y);
  const next = under && under.closest('button[data-key]');
  const now = fingers.get(id);
  if (next === now) return;
  press(now, false);
  press(next, true);
  fingers.set(id, next);
}

function lift(id) {
  press(fingers.get(id), false);
  fingers.delete(id);
}

function releaseAll() {
  for (const id of [...fingers.keys()]) lift(id);
}

addEventListener('pointerdown', (e) => {
  if (!e.target.closest('button[data-key]')) return;
  e.preventDefault();
  frame.contentWindow.focus();
  fingers.set(e.pointerId, null);
  move(e.pointerId, e.clientX, e.clientY);
});
addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) move(e.pointerId, e.clientX, e.clientY); });
addEventListener('pointerup', (e) => lift(e.pointerId));
addEventListener('pointercancel', (e) => lift(e.pointerId));
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('blur', () => { if (document.activeElement !== frame) releaseAll(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
frame.addEventListener('load', () => frame.contentWindow.focus());
