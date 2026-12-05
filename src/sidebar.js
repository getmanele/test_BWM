function meta(source) {
  return [source.sub, source.region].filter(Boolean).join(' · ');
}

function sourceButton(source, { rank, active }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `source${source.tier === 'priority' ? ' source-priority' : ''}${active ? ' is-active' : ''}`;
  button.dataset.id = source.id;

  if (rank) {
    const rankEl = document.createElement('span');
    rankEl.className = 'rank';
    rankEl.textContent = String(rank);
    button.appendChild(rankEl);
  }

  const dot = document.createElement('span');
  dot.className = 'dot';
  dot.style.color = source.color;
  button.appendChild(dot);

  const text = document.createElement('span');
  text.className = 'source-text';
  const name = document.createElement('span');
  name.className = 'source-name';
  name.textContent = source.name;
  text.appendChild(name);
  const details = document.createElement('span');
  details.className = 'source-meta';
  details.textContent = meta(source);
  text.appendChild(details);
  button.appendChild(text);
  return button;
}

export function mountSidebar(root, state, handlers) {
  root.innerHTML = '';

  const brand = document.createElement('div');
  brand.className = 'brand';
  brand.textContent = 'BWM';
  const sub = document.createElement('div');
  sub.className = 'brand-sub';
  sub.textContent = 'Buy With Me';
  root.append(brand, sub);

  const modeLabel = document.createElement('p');
  modeLabel.className = 'mode-label';
  const querySection = document.createElement('section');
  querySection.className = 'section query-section';
  const queryTitle = document.createElement('h2');
  const queryLead = document.createElement('p');
  queryLead.className = 'section-lead';
  const queryForm = document.createElement('form');
  queryForm.className = 'add-form query-form';
  queryForm.id = 'query-form';
  const queryInput = document.createElement('input');
  queryInput.id = 'query-input';
  queryInput.type = 'text';
  queryInput.maxLength = 48;
  queryInput.placeholder = 'Ryzen 9950, RTX 5080…';
  queryInput.autocomplete = 'off';
  const querySubmit = document.createElement('button');
  querySubmit.type = 'submit';
  querySubmit.className = 'submit-btn';
  querySubmit.textContent = 'Добавить';
  queryForm.append(queryInput, querySubmit);
  const queryError = document.createElement('p');
  queryError.className = 'error';
  queryError.hidden = true;
  const queryList = document.createElement('ul');
  queryList.id = 'query-list';
  querySection.append(queryTitle, queryLead, queryForm, queryError, queryList);

  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = state.note;
  root.append(modeLabel, querySection, note);

  const prioritySection = document.createElement('section');
  prioritySection.className = 'section';
  const priorityTitle = document.createElement('h2');
  const priorityLead = document.createElement('p');
  priorityLead.className = 'section-lead';
  const priorityList = document.createElement('ol');
  priorityList.id = 'priority-list';
  prioritySection.append(priorityTitle, priorityLead, priorityList);

  const addSection = document.createElement('div');
  addSection.className = 'add-section';
  const addButton = document.createElement('button');
  addButton.type = 'button';
  addButton.className = 'add-btn';
  addButton.id = 'add-source';
  addButton.textContent = '+ добавить';
  const form = document.createElement('form');
  form.className = 'add-form';
  form.id = 'add-form';
  form.hidden = true;
  const input = document.createElement('input');
  input.id = 'add-input';
  input.name = 'name';
  input.type = 'text';
  input.maxLength = 32;
  input.placeholder = 'Название площадки';
  input.autocomplete = 'off';
  const submit = document.createElement('button');
  submit.type = 'submit';
  submit.className = 'submit-btn';
  submit.textContent = 'Добавить';
  form.append(input, submit);
  const error = document.createElement('p');
  error.className = 'error';
  error.id = 'add-error';
  error.hidden = true;
  addSection.append(addButton, form, error);

  const discoveredSection = document.createElement('section');
  discoveredSection.className = 'section';
  const discoveredTitle = document.createElement('h2');
  discoveredTitle.textContent = 'Найденные ресурсы';
  const discoveredLead = document.createElement('p');
  discoveredLead.className = 'section-lead';
  discoveredLead.textContent = 'Площадки с удобной доставкой по Европе.';
  const discoveredList = document.createElement('ul');
  discoveredList.id = 'discovered-list';
  discoveredSection.append(discoveredTitle, discoveredLead, discoveredList);

  root.append(prioritySection, addSection, discoveredSection);

  let selectedId = null;
  const copy = {
    buy: {
      label: 'Покупка',
      queries: 'Запросы на покупку',
      lead: 'Сейчас покупаем эти позиции. Запрос можно добавить или удалить.',
      sources: 'Где покупаем',
      sourcesLead: 'Сначала эти площадки, в указанном порядке.',
    },
    sell: {
      label: 'Продажа',
      queries: 'Запросы на продажу',
      lead: 'Что продаём. Список справа обновится вместе с запросами.',
      sources: 'Куда продаём',
      sourcesLead: 'Те же площадки, в том же порядке.',
    },
  };

  function paintQueries() {
    const mode = state.mode === 'sell' ? 'sell' : 'buy';
    const text = copy[mode];
    modeLabel.textContent = text.label;
    modeLabel.dataset.mode = mode;
    queryTitle.textContent = text.queries;
    queryLead.textContent = text.lead;
    priorityTitle.textContent = text.sources;
    priorityLead.textContent = text.sourcesLead;
    queryInput.placeholder = mode === 'buy' ? 'Новый запрос на покупку' : 'Новый запрос на продажу';
    queryList.innerHTML = '';
    const queries = state.search[mode];
    if (!queries.length) {
      const empty = document.createElement('li');
      empty.className = 'query-empty';
      empty.textContent = mode === 'buy' ? 'Запросов на покупку нет.' : 'Запросов на продажу нет.';
      queryList.append(empty);
      return;
    }
    queries.forEach((query) => {
      const item = document.createElement('li');
      item.className = 'query-row';
      const name = document.createElement('span');
      name.className = 'query-text';
      name.textContent = query.text;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'remove';
      remove.setAttribute('aria-label', `Удалить запрос ${query.text}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => handlers.onRemoveQuery(query.id));
      item.append(name, remove);
      queryList.append(item);
    });
  }

  function paint() {
    priorityList.innerHTML = '';
    state.priority.forEach((source, index) => {
      const item = document.createElement('li');
      const button = sourceButton(source, { rank: index + 1, active: source.id === selectedId });
      button.addEventListener('click', () => handlers.onSelect(source.id));
      item.append(button);
      priorityList.append(item);
    });

    discoveredList.innerHTML = '';
    [...state.discovered, ...state.userAdded].forEach((source) => {
      const item = document.createElement('li');
      item.className = 'source-row';
      const button = sourceButton(source, { active: source.id === selectedId });
      button.addEventListener('click', () => handlers.onSelect(source.id));
      item.append(button);
      if (source.userAdded) {
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'remove';
        remove.setAttribute('aria-label', `Убрать ${source.name}`);
        remove.textContent = '×';
        remove.addEventListener('click', () => handlers.onRemove(source.id));
        item.append(remove);
      }
      discoveredList.append(item);
    });
    paintQueries();
  }

  queryForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = handlers.onAddQuery(queryInput.value);
    if (result?.error) {
      queryError.hidden = false;
      queryError.textContent = result.error;
      return;
    }
    queryInput.value = '';
    queryError.hidden = true;
    paintQueries();
  });

  addButton.addEventListener('click', () => {
    form.hidden = !form.hidden;
    error.hidden = true;
    if (!form.hidden) input.focus();
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const result = handlers.onAdd(input.value);
    if (result?.error) {
      error.hidden = false;
      error.textContent = result.error;
      return;
    }
    input.value = '';
    form.hidden = true;
    error.hidden = true;
    paint();
  });

  paint();

  return {
    setSelected(id) {
      selectedId = id;
      paint();
    },
    refresh: paint,
    setMode() {
      queryError.hidden = true;
      paint();
    },
  };
}
