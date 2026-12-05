const STORAGE_KEY = 'bwm.sourceMemory';

const EXTRA_COLORS = ['#F472B6', '#A3E635', '#FBBF24', '#60A5FA', '#FB7185', '#22D3EE', '#E879F9', '#34D399'];

function readStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function normalizeQueries(value, fallback) {
  if (!Array.isArray(value)) return fallback.map((query) => ({ ...query }));
  return value
    .filter((query) => query && typeof query.text === 'string' && query.text.trim())
    .map((query) => ({ id: String(query.id || slug(query.text)), text: query.text.trim() }));
}

export function createState(memory) {
  const stored = readStorage();
  const userAdded = Array.isArray(stored?.userAdded) ? stored.userAdded : [];
  return {
    product: memory.product,
    note: memory.note,
    queries: memory.queries,
    mode: stored?.mode === 'sell' ? 'sell' : 'buy',
    search: {
      buy: normalizeQueries(stored?.search?.buy, memory.search.buy),
      sell: normalizeQueries(stored?.search?.sell, memory.search.sell),
    },
    priority: memory.priority.map((source) => ({ ...source, tier: 'priority' })),
    discovered: memory.discovered.map((source) => ({ ...source, tier: 'discovered' })),
    userAdded: userAdded.map((source) => ({
      ...source,
      tier: 'discovered',
      userAdded: true,
    })),
  };
}

export function allSources(state) {
  return [...state.priority, ...state.discovered, ...state.userAdded];
}

export function loadUserAdded() {
  const data = readStorage();
  return Array.isArray(data?.userAdded) ? data.userAdded : [];
}

export function snapshot(state) {
  return {
    product: 'BWM',
    name: 'Buy With Me',
    doNotScrape: true,
    doNotLogin: true,
    preference: 'Query priority first, in order, then discovered, then userAdded.',
    queries: state.queries,
    mode: state.mode,
    search: state.search,
    searchOrder: allSources(state).map((source) => source.id),
    priority: state.priority,
    discovered: state.discovered,
    userAdded: state.userAdded,
    savedAt: new Date().toISOString(),
  };
}

export function saveMemory(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot(state)));
  } catch {
    // The JSON file in the app stays the source list if the browser blocks storage.
  }
}

export function validateNewSource(name, state) {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) {
    return { error: 'Введите название — хотя бы 2 символа.' };
  }
  if (trimmed.length > 32) {
    return { error: 'Название длиннее 32 символов.' };
  }
  const exists = allSources(state).some((source) => source.name.toLowerCase() === trimmed.toLowerCase());
  if (exists) {
    return { error: 'Такой источник уже есть.' };
  }
  return { name: trimmed };
}

function slug(text) {
  return text
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u0400-\u04ff-]+/gi, '')
    .slice(0, 24);
}

export function validateQuery(text, queries) {
  const trimmed = text.trim().replace(/\s+/g, ' ');
  if (trimmed.length < 2) return { error: 'Введите запрос — хотя бы 2 символа.' };
  if (trimmed.length > 48) return { error: 'Запрос длиннее 48 символов.' };
  if (queries.some((query) => query.text.toLowerCase() === trimmed.toLowerCase())) {
    return { error: 'Такой запрос уже есть в этом режиме.' };
  }
  return { text: trimmed };
}

export function makeQuery(text) {
  const base = slug(text) || 'query';
  return { id: `${base}-${Math.random().toString(36).slice(2, 6)}`, text };
}

export function makeUserSource(name, state) {
  const used = new Set(allSources(state).map((source) => source.color.toLowerCase()));
  const color = EXTRA_COLORS.find((entry) => !used.has(entry.toLowerCase()))
    ?? EXTRA_COLORS[state.userAdded.length % EXTRA_COLORS.length];
  const slug = name
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9\u0400-\u04ff-]+/gi, '')
    .slice(0, 24);
  return {
    id: `user-${slug || 'source'}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    sub: '',
    region: 'Добавлено вручную',
    url: '',
    color,
    tier: 'discovered',
    userAdded: true,
  };
}
