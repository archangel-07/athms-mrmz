// While the story panel or the settings menu is open, the buttons at the top right
// step out of the way (the music pill stays). Counted, so two overlapping panels
// do not bring the buttons back early.
let n = 0;
export function panelUp(on) {
  n = Math.max(0, n + (on ? 1 : -1));
  document.body.classList.toggle('panel-up', n > 0);
}
