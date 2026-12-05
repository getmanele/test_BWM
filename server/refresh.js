import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const listingsPath = fileURLToPath(new URL('../src/data/listings.json', import.meta.url));

function warsawLabel(date) {
  const formatted = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Europe/Warsaw',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
  return `${formatted} (Варшава)`;
}

function formatMoney(amount, currency) {
  if (currency === 'UAH') return `${new Intl.NumberFormat('ru-RU').format(Math.round(amount)).replace(/\u00a0/g, ' ')} ₴`;
  if (currency === 'EUR') {
    return `${new Intl.NumberFormat('de-DE', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 }).format(amount)} €`;
  }
  return null;
}

function structuredUpdate(html) {
  const availability = [...html.matchAll(/"availability"\s*:\s*"([^"]+)"/gi)].map((match) => match[1]);
  const prices = [...html.matchAll(/"price"\s*:\s*"?(\d+(?:\.\d+)?)"?/gi)].map((match) => match[1]);
  const currencies = [...html.matchAll(/"priceCurrency"\s*:\s*"(UAH|EUR)"/gi)].map((match) => match[1]);
  const update = {};
  const stock = new Set(availability.map((value) => {
    if (/OutOfStock|SoldOut|Discontinued/i.test(value)) return 'out';
    if (/InStock|LimitedAvailability|PreOrder|InStoreOnly/i.test(value)) return 'in';
    return 'other';
  }));
  if (stock.size === 1 && stock.has('out')) update.status = 'Нет в наличии';
  if (stock.size === 1 && stock.has('in')) update.status = 'В наличии';
  if (prices.length === 1 && new Set(currencies).size === 1) {
    const formatted = formatMoney(Number(prices[0]), currencies[0]);
    if (formatted) update.price = formatted;
  }
  return update;
}

async function readPage(url) {
  const response = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(12000),
    headers: {
      'accept': 'text/html,application/xhtml+xml',
      'accept-language': 'ru,uk,de,en',
      'user-agent': 'Mozilla/5.0 (compatible; BWM/1.0; +https://github.com/getmanele/test_BWM)',
    },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const html = await response.text();
  if (html.length < 400) throw new Error('Страница пустая или закрыта');
  return html;
}

async function refreshOne(listing) {
  try {
    const html = await readPage(listing.url);
    return { ...listing, ...structuredUpdate(html), refreshError: '' };
  } catch (error) {
    return {
      ...listing,
      refreshError: error.name === 'TimeoutError' ? 'Страница не ответила' : error.message,
    };
  }
}

export async function refreshListings() {
  const catalog = JSON.parse(await readFile(listingsPath, 'utf8'));
  const jobs = [];
  for (const group of catalog.queries) {
    for (const listing of group.listings) jobs.push(refreshOne(listing));
  }
  const refreshed = await Promise.all(jobs);
  let cursor = 0;
  let updated = 0;
  let failed = 0;
  for (const group of catalog.queries) {
    group.listings = group.listings.map((listing) => {
      const next = refreshed[cursor];
      cursor += 1;
      if (next.refreshError) failed += 1;
      else updated += 1;
      return next;
    });
  }
  const now = new Date();
  catalog.lastAttempt = {
    at: now.toISOString(),
    label: warsawLabel(now),
    updated,
    failed,
  };
  if (updated > 0) {
    catalog.checkedAt = now.toISOString();
    catalog.checkedLabel = warsawLabel(now);
  }
  await writeFile(listingsPath, `${JSON.stringify(catalog, null, 2)}\n`);
  return catalog;
}
