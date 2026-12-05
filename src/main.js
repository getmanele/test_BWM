import memory from './data/sources.json';
import {
  createState,
  makeQuery,
  makeUserSource,
  saveMemory,
  validateNewSource,
  validateQuery,
} from './sources.js';
import { mountSidebar } from './sidebar.js';
import { mountResults } from './results.js';
import { createScene } from './scene.js';

const state = createState(memory);
saveMemory(state);

const viewport = document.getElementById('viewport');
const sidebarRoot = document.getElementById('sidebar');
const results = mountResults(document.getElementById('results'), () => state);
const buyButton = document.getElementById('mode-buy');
const sellButton = document.getElementById('mode-sell');

function setMode(mode) {
  state.mode = mode === 'sell' ? 'sell' : 'buy';
  saveMemory(state);
  document.body.dataset.mode = state.mode;
  buyButton.classList.toggle('is-active', state.mode === 'buy');
  sellButton.classList.toggle('is-active', state.mode === 'sell');
  buyButton.setAttribute('aria-pressed', String(state.mode === 'buy'));
  sellButton.setAttribute('aria-pressed', String(state.mode === 'sell'));
  sidebar.setMode();
  results.paint();
}

let scene;
const sidebar = mountSidebar(sidebarRoot, state, {
  onSelect: (id) => select(id),
  onAddQuery: (text) => {
    const mode = state.mode === 'sell' ? 'sell' : 'buy';
    const check = validateQuery(text, state.search[mode]);
    if (check.error) return check;
    state.search[mode].push(makeQuery(check.text));
    saveMemory(state);
    results.paint();
    return { ok: true };
  },
  onRemoveQuery: (id) => {
    const mode = state.mode === 'sell' ? 'sell' : 'buy';
    const index = state.search[mode].findIndex((query) => query.id === id);
    if (index < 0) return;
    state.search[mode].splice(index, 1);
    saveMemory(state);
    sidebar.setMode();
    results.paint();
  },
  onAdd: (name) => {
    const check = validateNewSource(name, state);
    if (check.error) return check;
    const source = makeUserSource(check.name, state);
    state.userAdded.push(source);
    saveMemory(state);
    scene.addDiscovered(source);
    select(source.id);
    return { ok: true };
  },
  onRemove: (id) => {
    const index = state.userAdded.findIndex((source) => source.id === id);
    if (index < 0) return;
    state.userAdded.splice(index, 1);
    saveMemory(state);
    scene.removeNode(id);
    sidebar.setSelected(null);
  },
});

scene = createScene(viewport, state, {
  onSelect: (id) => select(id),
});

buyButton.addEventListener('click', () => setMode('buy'));
sellButton.addEventListener('click', () => setMode('sell'));
setMode(state.mode);

function select(id) {
  scene.select(id);
  sidebar.setSelected(id);
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => scene.destroy());
}
