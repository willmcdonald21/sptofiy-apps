import test from 'node:test';
import assert from 'node:assert/strict';
import { wantsControls } from '../public/js/controls.js';
import { label } from '../public/js/label.js';
import { createPanels } from '../public/js/panels.js';

test('only the top of the screen brings up the controls', () => {
  const at = (clientY, more = {}) => ({ type: 'pointermove', pointerType: 'mouse', clientY, ...more });
  const room = { height: 1000, panelOpen: null };
  assert.deepEqual([0, 200, 201, 900].map((y) => wantsControls(at(y), room)), [true, true, false, false]);
  assert.equal(wantsControls(at(900), { ...room, panelOpen: 'decorate' }), true);
  assert.equal(wantsControls(at(900, { pointerType: 'touch' }), room), true);
  assert.equal(wantsControls({ type: 'keydown' }, room), true);
});

test('a button gets its icon, spoken name and tooltip together', () => {
  const span = {}; const use = { setAttribute(name, value) { this[name] = value; } }; const classes = {};
  const button = { querySelector: (s) => ({ span, use })[s], classList: { toggle: (c, on) => { classes[c] = on; } } };
  label(button, 'Pause', { icon: 'pause' });
  assert.deepEqual([button.ariaLabel, button.title, span.textContent, use.href, classes.words], ['Pause', 'Pause', 'Pause', '#i-pause', false]);
  label(button, 'Play sound here', { words: true });
  assert.deepEqual([button.title, use.href, classes.words], ['', '#i-pause', true]);
});

test('one panel at a time, closed by its button, Esc or a click on the room', () => {
  const on = {};
  const panels = createPanels({ addEventListener: (type, fn) => { on[type] = fn; } });
  const [a, b] = [0, 1].map(() => ({ button: {}, panel: { hidden: true } }));
  let opened = 0;
  panels.add('a', a.button, a.panel); panels.add('b', b.button, b.panel, () => { opened++; });
  const shown = () => [!a.panel.hidden, !b.panel.hidden];
  a.button.onclick(); assert.deepEqual(shown(), [true, false]);
  b.button.onclick(); assert.deepEqual([shown(), opened, a.button.ariaExpanded, b.button.ariaExpanded], [[false, true], 1, 'false', 'true']);
  b.button.onclick(); assert.deepEqual([shown(), panels.open], [[false, false], null]);
  a.button.onclick(); on.keydown({ key: 'Escape' }); assert.deepEqual(shown(), [false, false]);
  a.button.onclick(); on.pointerdown({ target: { closest: () => ({}) } }); assert.deepEqual(shown(), [true, false]);
  on.pointerdown({ target: { closest: () => null } }); assert.deepEqual(shown(), [false, false]);
});
