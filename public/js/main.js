import { createControls, createMessage } from './controls.js';
import { createDemo } from './demo.js';
import { createPile } from './pile.js';
import { createRoom, loadImage } from './room.js';
import { createScene } from './scene.js';
import { createSettings, readJson, writeJson } from './settings.js';

const PILE_KEY = 'vinylroom.pile.demo'; // the demo never mixes with your real pile

const scene = createScene();
const say = createMessage(document.getElementById('message'));
const pile = createPile({ saved: readJson(localStorage, PILE_KEY) });
const room = createRoom({
  pile, scene, loadImage,
  save: (covers) => writeJson(localStorage, PILE_KEY, covers),
});

const settings = createSettings(localStorage, apply);
const controls = createControls({ settings, say, onClear: () => room.clear() });
function apply(values) {
  scene.applySettings(values);
  room.setPlainLabel(values.plainLabel);
  controls.refresh();
}
apply(settings.values);

createDemo({ room, pile, say });
