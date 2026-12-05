import listings from './data/listings.json';

function countLabel(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return 'позиция';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'позиции';
  return 'позиций';
}

function listingCard(item) {
  const link = document.createElement('a');
  link.className = 'listing';
  link.href = item.url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  const top = document.createElement('div');
  top.className = 'listing-top';
  const source = document.createElement('span');
  source.className = 'listing-source';
  source.textContent = item.source;
  const status = document.createElement('span');
  status.className = 'listing-status';
  status.dataset.status = item.status;
  status.textContent = item.status;
  top.append(source, status);

  const title = document.createElement('div');
  title.className = 'listing-title';
  title.textContent = item.title;

  const price = document.createElement('div');
  price.className = 'listing-price';
  price.textContent = item.was ? `${item.price}  ·  было ${item.was}` : item.price;

      const detail = document.createElement('div');
  detail.className = 'listing-detail';
  detail.textContent = item.refreshError
    ? `${item.detail} Не обновлено: ${item.refreshError}.`
    : item.detail;

  link.append(top, title, price, detail);
  return link;
}

function matchGroup(query) {
  const text = query.text.toLowerCase();
  return listings.queries.find((group) => group.id === query.id
    || text.includes(String(group.ask).toLowerCase())
    || text.includes(group.id));
}

export function mountResults(root, getState) {
  const head = document.createElement('div');
  head.className = 'results-head';
  const kicker = document.createElement('div');
  kicker.className = 'results-kicker';
  const refresh = document.createElement('button');
  refresh.type = 'button';
  refresh.id = 'refresh-listings';
  refresh.className = 'refresh-btn';
  refresh.textContent = 'Обновить';
  head.append(kicker, refresh);
  const title = document.createElement('h2');
  title.className = 'results-title';
  const note = document.createElement('p');
  note.className = 'note';
  const list = document.createElement('div');
  list.id = 'listing-groups';
  const foot = document.createElement('p');
  foot.className = 'results-foot';
  root.replaceChildren(head, title, note, list, foot);

  let refreshError = '';

  function snapshotNote(mode) {
    if (refreshError) return refreshError;
    if (mode !== 'buy') return 'Запросы на продажу. Готового снимка чужих объявлений для продажи нет.';
    const attempt = listings.lastAttempt;
    const attemptText = attempt
      ? ` Последняя проверка ${attempt.label}: открыто ${attempt.updated}, не открылось ${attempt.failed}.`
      : '';
    return `Снимок ${listings.checkedLabel}.${attemptText} «Обновить» заново открывает эти страницы, без входа в аккаунты.`;
  }

  async function onRefresh() {
    refresh.disabled = true;
    refresh.textContent = 'Обновляю…';
    refreshError = '';
    try {
      const response = await fetch('/api/refresh', { method: 'POST' });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Не удалось обновить');
      listings.checkedAt = data.checkedAt;
      listings.checkedLabel = data.checkedLabel;
      listings.queries = data.queries;
      listings.lastAttempt = data.lastAttempt;
    } catch (error) {
      refreshError = error.message || 'Не удалось обновить';
    } finally {
      refresh.disabled = false;
      refresh.textContent = 'Обновить';
      paint();
    }
  }

  refresh.addEventListener('click', onRefresh);

  function paint() {
    const state = getState();
    const mode = state.mode === 'sell' ? 'sell' : 'buy';
    const queries = state.search[mode];
    root.dataset.mode = mode;
    kicker.textContent = mode === 'buy' ? 'Объявления на покупку' : 'Объявления на продажу';
    title.textContent = queries.length
      ? queries.map((query) => query.text).join(' · ')
      : (mode === 'buy' ? 'Нечего покупать' : 'Нечего продавать');
    note.textContent = snapshotNote(mode);
    refresh.hidden = mode !== 'buy';
    list.innerHTML = '';

    if (!queries.length) {
      const empty = document.createElement('p');
      empty.className = 'query-empty';
      empty.textContent = mode === 'buy'
        ? 'Добавьте запрос слева, и здесь появятся объявления из снимка, если они есть.'
        : 'Запросов на продажу нет. Добавьте их слева.';
      list.append(empty);
    }

    queries.forEach((query) => {
      const section = document.createElement('section');
      section.className = 'section';
      section.dataset.query = query.id;
      const heading = document.createElement('h3');
      heading.textContent = query.text;
      section.append(heading);

      const group = mode === 'buy' ? matchGroup(query) : null;
      const found = group?.listings ?? [];
      const ask = document.createElement('p');
      ask.className = 'section-lead';
      ask.textContent = found.length
        ? `${found.length} ${countLabel(found.length)}`
        : 'В снимке нет объявлений по этому запросу.';
      section.append(ask);
      found.forEach((item) => section.append(listingCard(item)));
      list.append(section);
    });

    foot.textContent = mode === 'buy' && queries.length
      ? `${listings.skipped} ${listings.notOpened}`
      : '';
  }

  paint();
  return { paint };
}
