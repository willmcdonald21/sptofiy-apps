// The panels under the control bar. Only one is open at a time.

export function createPanels(doc = document) {
  const all = new Map();
  let open = null;

  function show(name) {
    if (name === open) return;
    open = name;
    for (const [key, { button, panel }] of all) {
      panel.hidden = key !== open;
      button.ariaExpanded = button.ariaPressed = String(key === open);
    }
    all.get(open)?.onOpen?.();
  }

  doc.addEventListener('keydown', (event) => { if (event.key === 'Escape') show(null); });
  // In full screen the browser keeps Esc for itself, so a click on the room closes them too.
  doc.addEventListener('pointerdown', (event) => { if (open && !event.target.closest?.('#top')) show(null); });

  return {
    add(name, button, panel, onOpen) {
      all.set(name, { button, panel, onOpen });
      button.onclick = () => show(open === name ? null : name);
    },
    close(name) { if (open === name) show(null); },
    get open() { return open; },
  };
}
