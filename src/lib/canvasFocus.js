// Hand-off between search and the Visuals canvas: "jump to this canvas item".
// If the canvas is mounted, an event reaches it at once; otherwise the id is
// kept until the canvas has loaded and asks for it.
let pending = null;
export const CANVAS_FOCUS_EVENT = 'trove:canvas-focus';

export function requestCanvasFocus(id, mounted) {
  if (mounted) {
    window.dispatchEvent(new CustomEvent(CANVAS_FOCUS_EVENT, { detail: { id } }));
    return;
  }
  pending = id;
}

export function takePendingFocus() {
  const id = pending;
  pending = null;
  return id;
}
