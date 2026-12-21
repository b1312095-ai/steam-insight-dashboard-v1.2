const PRICE_LABELS = {
  '免費': '免費',
  'US$0.49–9.99': '$1-9',
  'US$10–29.99': '$10-29',
  'US$30–49.99': '$30-49',
  'US$50以上': '$50+'
};

const PAGE_NAMES = new Set(['overview', 'attention', 'studio', 'genre', 'platform', 'pricing', 'reviews']);
let gamesPromise;

async function getGames() {
  if (!gamesPromise) {
    gamesPromise = (async () => {
      const base = (import.meta.env.BASE_URL || '/').replace(/\/?$/, '/');
      const manifestResponse = await fetch(base + 'data/manifest.json');
      if (!manifestResponse.ok) throw new Error('無法讀取 Steam 資料索引：' + manifestResponse.status);
      const manifest = await manifestResponse.json();
      if (manifest.recordCount !== 30624) throw new Error('資料索引筆數不符合預期。');
      const chunks = await Promise.all(manifest.files.map(async (item) => {
        const response = await fetch(base + 'data/' + item.file);
        if (!response.ok) throw new Error('無法讀取資料分片：' + item.file);
        return response.json();
      }));
      const all = chunks.flat();
      if (all.length !== manifest.recordCount) throw new Error('遊戲資料筆數不符：預期 ' + manifest.recordCount + '，實際 ' + all.length);
      return all;
    })().catch((error) => {
      gamesPromise = null;
      throw error;
    });
  }
  return gamesPromise;
}

const jsonResponse = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }
  });

const num = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
const sum = (items, field) => items.reduce((total, item) => total + num(item[field]), 0);
const avg = (items, field) => {
  const values = items.map((item) => item[field]).filter((value) => value !== null && value !== undefined && Number.isFinite(Number(value)));
  return values.length ? values.reduce((total, value) => total + Number(value), 0) / values.length : 0;
};
const sortedUnique = (values) => [...new Set(values.filter((value) => value !== null && value !== undefined && value !== ''))]
  .sort((a, b) => String(a).localeCompare(String(b), 'zh-Hant'));
const group = (items, keyFn) => {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
};
const rowsFromGroups = (items, keyFn, build) =>
  [...group(items, keyFn)].map(([key, rows]) => build(key, rows));
const byNumberDesc = (field) => (a, b) => num(b[field]) - num(a[field]);
const compareName = (a, b) => String(a.Name || '').localeCompare(String(b.Name || ''), 'zh-Hant');
const values = (params, key) => params.getAll(key).flatMap((value) => value.split(',')).map((value) => value.trim()).filter(Boolean).slice(0, 40);

function filterGames(all, params) {
  let result = all;
  const year = params.get('year') || '2016-2025';
  if (/^\d{4}-\d{4}$/.test(year)) {
    const [start, end] = year.split('-').map(Number);
    if (start >= 1997 && end <= 2025 && start <= end) {
      result = result.filter((game) => num(game.Release_Year) >= start && num(game.Release_Year) <= end);
    }
  } else if (/^\d{4}$/.test(year)) {
    const value = Number(year);
    if (value >= 1997 && value <= 2025) result = result.filter((game) => num(game.Release_Year) === value);
  }

  const genres = values(params, 'genre');
  if (genres.length) result = result.filter((game) => genres.includes(game.Primary_Genre));
  const studios = values(params, 'studio');
  if (studios.length) result = result.filter((game) => studios.includes(game.Studio_Tier));

  const models = values(params, 'model').map((value) =>
    value === '免費遊玩' ? '免費 F2P' : value === '付費購買' ? '付費 Paid' : value
  );
  if (models.length) result = result.filter((game) => models.includes(game.Monetization_Model));

  const prices = values(params, 'price').map((value) => PRICE_LABELS[value] || value);
  if (prices.length) result = result.filter((game) => prices.includes(game.Price_Tier));

  const platformMap = {
    'Windows': [true, false, false],
    'Windows + Mac': [true, true, false],
    'Windows + Linux': [true, false, true],
    'Windows + Mac + Linux': [true, true, true],
    'Mac': [false, true, false],
    'Mac + Linux': [false, true, true],
    'Linux': [false, false, true]
  };
  const platforms = values(params, 'platform');
  if (platforms.length) {
    const combos = platforms.map((value) => platformMap[value]).filter(Boolean);
    if (combos.length) result = result.filter((game) => combos.some((combo) =>
      Boolean(game.Windows) === combo[0] && Boolean(game.Mac) === combo[1] && Boolean(game.Linux) === combo[2]
    ));
  }

  const selectedField = params.get('xfield');
  const selectedValue = params.get('xvalue');
  if (selectedField === 'Platform_Combo' && platformMap[selectedValue]) {
    const combo = platformMap[selectedValue];
    result = result.filter((game) =>
      Boolean(game.Windows) === combo[0] && Boolean(game.Mac) === combo[1] && Boolean(game.Linux) === combo[2]
    );
  } else if (selectedField && selectedValue !== null &&
    ['Release_Year', 'Primary_Genre', 'Studio_Tier', 'Price_Tier', 'Monetization_Model'].includes(selectedField)) {
    result = result.filter((game) => String(game[selectedField]) === selectedValue);
  }
  return result;
}

const chart = (title, rows, options = {}) => {
  const type = options.type || 'bar';
  return {
    title,
    wide: Boolean(options.wide),
    type,
    xName: options.xName || '',
    yName: options.yName || '',
    hint: options.hint || '依目前篩選條件統計',
    labels: type === 'scatter' ? rows.map((_, index) => String(index + 1)) : rows.map((item) => String(item.label)),
    values: type === 'scatter' ? rows.map((item) => item.y) : rows.map((item) => item.value),
    points: type === 'scatter' ? rows.map((item) => [item.x, item.y]) : undefined,
    appIds: rows.some((item) => item.AppID !== null && item.AppID !== undefined) ? rows.map((item) => item.AppID ?? null) : undefined
  };
};

const kpiDefinitions = {
  overview: ['符合篩選條件的遊戲筆數。', '所有遊戲 Price 的算術平均，免費遊戲以 US$0 納入。', '正面評論總數 ÷ 正負面評論總數，屬評論數加權比率。', '所有符合條件遊戲的 Total_Reviews 加總。'],
  attention: ['Est_Owners_Mid 的中位數；代表單款遊戲估計擁有者數，不是去重玩家數。', 'Est_Revenue 加總；資料集估計值，不是 Steam 實際營收。', '各遊戲 Total_Reviews 的算術平均。', '所有符合條件遊戲的評論數加總。'],
  studio: ['Studio_Tier 為獨立的遊戲筆數。', 'Studio_Tier 為非獨立的遊戲筆數。', '獨立遊戲 Total_Reviews 的算術平均。', '非獨立遊戲 Total_Reviews 的算術平均。'],
  genre: ['篩選後有資料的主要遊戲類型數。', '遊戲筆數最多的主要類型。', 'Total_Reviews 加總最多的主要類型。', '各遊戲 Positive_Rate 的算術平均，不是評論數加權比率。'],
  platform: ['Windows=1 的遊戲筆數。', 'Mac=1 的遊戲筆數。', 'Linux=1 的遊戲筆數。', 'Price=0 的遊戲筆數 ÷ 符合條件遊戲筆數。'],
  pricing: ['所有遊戲 Price 的算術平均，免費遊戲以 US$0 納入。', '僅 Price>0 的遊戲價格算術平均。', '符合條件遊戲中的最高 Price。', '僅 Price>0 且 Discount>0 的遊戲 Discount 算術平均。'],
  reviews: ['正面評論總數 ÷ 正負面評論總數，屬評論數加權比率。', '各遊戲 Positive_Rate 的算術平均，每款遊戲權重相同。', 'Positive 欄位加總。', 'Negative 欄位加總。']
};

function dashboardData(page, rows, params) {
  const kpis = [];
  const charts = [];
  const insights = [];
  const rankParam = params.get('rank') || '10';
  const rankLimit = rankParam === 'all' ? 200 : Math.max(10, Math.min(50, Number(rankParam) || 10));

  if (page === 'overview') {
    const totalReviews = sum(rows, 'Total_Reviews');
    const positives = sum(rows, 'Positive');
    kpis.push(rows.length, avg(rows, 'Price'), totalReviews ? positives / totalReviews : 0, totalReviews);
    const years = rowsFromGroups(rows, (game) => game.Release_Year, (label, items) => ({ label, value: items.length }))
      .sort((a, b) => num(a.label) - num(b.label));
    const freePaid = rowsFromGroups(rows, (game) => num(game.Price) === 0 ? '免費遊玩' : '付費購買', (label, items) => ({ label, value: items.length }));
    const prices = rowsFromGroups(rows, (game) => game.Price_Tier, (label, items) => ({
      label: ({ '$1-9': 'US$0.49–9.99', '$10-29': 'US$10–29.99', '$30-49': 'US$30–49.99', '$50+': 'US$50以上' })[label] || '免費',
      value: items.length,
      minPrice: Math.min(...items.map((game) => num(game.Price)))
    })).sort((a, b) => a.minPrice - b.minPrice);
    charts.push(
      chart('各年度發行遊戲數量', years, { wide: true }),
      chart('免費與付費遊戲數量分布', freePaid, { type: 'pie' }),
      chart('各價格區間遊戲數量', prices)
    );
    const topYear = [...years].sort(byNumberDesc('value'))[0];
    if (topYear) insights.push('發行量最高的年份為 ' + topYear.label + ' 年，共 ' + topYear.value.toLocaleString('zh-TW') + ' 款。');
    if (freePaid.length) insights.push('目前篩選下，免費與付費遊戲分布為 ' + freePaid.map((item) => item.label + ' ' + item.value.toLocaleString('zh-TW') + ' 款').join('、') + '。');
  }

  if (page === 'attention') {
    const owners = rows.map((game) => game.Est_Owners_Mid).filter((value) => value !== null && value !== undefined).map(Number).sort((a, b) => a - b);
    const median = owners.length ? (owners[Math.floor((owners.length - 1) / 2)] + owners[Math.floor(owners.length / 2)]) / 2 : 0;
    kpis.push(median, sum(rows, 'Est_Revenue'), avg(rows, 'Total_Reviews'), sum(rows, 'Total_Reviews'));
    const scatter = [...rows].sort(byNumberDesc('Total_Reviews')).slice(0, 500).map((game) => ({ x: num(game.Total_Reviews), y: num(game.Est_Revenue) }));
    const ownerGroups = rowsFromGroups(rows, (game) => num(game.Price) === 0 ? '免費遊玩' : '付費購買', (label, items) => ({ label, value: avg(items, 'Est_Owners_Mid') }));
    const topReviews = [...rows].sort((a, b) => num(b.Total_Reviews) - num(a.Total_Reviews) || num(a.AppID) - num(b.AppID)).slice(0, rankLimit).map((game) => ({ label: game.Name, value: num(game.Total_Reviews), AppID: game.AppID }));
    const topRevenue = [...rows].sort((a, b) => num(b.Est_Revenue) - num(a.Est_Revenue) || num(a.AppID) - num(b.AppID)).slice(0, rankLimit).map((game) => ({ label: game.Name, value: num(game.Est_Revenue), AppID: game.AppID }));
    charts.push(
      chart('玩家評論數與預估營收關係', scatter, { type: 'scatter', wide: true, xName: '玩家評論數', yName: '預估營收（US$）' }),
      chart('免費與付費遊戲預估擁有者數比較', ownerGroups),
      chart('玩家評論數最高遊戲', topReviews),
      chart('預估營收最高遊戲', topRevenue)
    );
  }

  if (page === 'studio') {
    const studios = rowsFromGroups(rows, (game) => game.Studio_Tier, (label, items) => ({
      s: label, n: items.length, avg: avg(items, 'Total_Reviews'), reviews: sum(items, 'Total_Reviews'), rate: avg(items, 'Positive_Rate')
    }));
    const indie = studios.find((item) => item.s === '獨立') || {};
    const nonIndie = studios.find((item) => item.s === '非獨立') || {};
    kpis.push(indie.n || 0, nonIndie.n || 0, indie.avg || 0, nonIndie.avg || 0);
    for (const [title, key] of [['獨立與非獨立遊戲數量', 'n'], ['不同工作室類型總評論數', 'reviews'], ['不同工作室類型平均評論數', 'avg'], ['不同工作室類型平均好評率', 'rate']]) {
      charts.push(chart(title, studios.map((item) => ({ label: item.s, value: item[key] }))));
    }
    const studioCounts = [...studios].sort(byNumberDesc('n'));
    if (studioCounts.length) insights.push('遊戲數量較多的工作室類型為「' + studioCounts[0].s + '」，共 ' + Number(studioCounts[0].n).toLocaleString('zh-TW') + ' 款。');
  }

  if (page === 'genre') {
    const genres = rowsFromGroups(rows, (game) => game.Primary_Genre || '未分類', (label, items) => ({
      g: label, n: items.length, reviews: sum(items, 'Total_Reviews'), avg: avg(items, 'Total_Reviews'), rate: avg(items, 'Positive_Rate')
    }));
    const maxBy = (key) => [...genres].sort((a, b) => num(b[key]) - num(a[key]))[0];
    kpis.push(genres.length, maxBy('n')?.g || '-', maxBy('reviews')?.g || '-', avg(rows, 'Positive_Rate'));
    for (const [title, key] of [['各分類遊戲數量', 'n'], ['各分類評論總數', 'reviews'], ['各分類平均評論數', 'avg'], ['各分類平均好評率', 'rate']]) {
      const sorted = [...genres].sort((a, b) => num(b[key]) - num(a[key]) || String(a.g).localeCompare(String(b.g)));
      charts.push(chart(title, sorted.slice(0, rankLimit).map((item) => ({ label: item.g, value: item[key] }))));
    }
    if (charts.length) insights.push('目前遊戲數量最多的主要類型為「' + charts[0].labels[0] + '」。');
  }

  if (page === 'platform') {
    const windows = rows.filter((game) => Boolean(game.Windows)).length;
    const mac = rows.filter((game) => Boolean(game.Mac)).length;
    const linux = rows.filter((game) => Boolean(game.Linux)).length;
    const freeRatio = rows.length ? rows.filter((game) => num(game.Price) === 0).length / rows.length : 0;
    kpis.push(windows, mac, linux, freeRatio);
    const platformName = (game) => {
      if (game.Windows && !game.Mac && !game.Linux) return 'Windows';
      if (game.Windows && game.Mac && !game.Linux) return 'Windows + Mac';
      if (game.Windows && !game.Mac && game.Linux) return 'Windows + Linux';
      if (game.Windows && game.Mac && game.Linux) return 'Windows + Mac + Linux';
      if (!game.Windows && game.Mac && !game.Linux) return 'Mac';
      if (!game.Windows && game.Mac && game.Linux) return 'Mac + Linux';
      if (!game.Windows && !game.Mac && game.Linux) return 'Linux';
      return '未提供平台';
    };
    const combos = rowsFromGroups(rows, platformName, (label, items) => ({
      label, value: items.length, owners: avg(items, 'Est_Owners_Mid'), reviews: avg(items, 'Total_Reviews')
    })).sort(byNumberDesc('value'));
    const freePaid = rowsFromGroups(rows, (game) => num(game.Price) === 0 ? '免費遊玩' : '付費購買', (label, items) => ({ label, value: avg(items, 'Positive_Rate') }));
    charts.push(
      chart('Windows、macOS 與 Linux 支援遊戲數量', [{ label: 'Windows', value: windows }, { label: 'macOS', value: mac }, { label: 'Linux', value: linux }]),
      chart('平台支援組合分布', combos),
      chart('不同平台組合平均預估擁有者數', combos.map((item) => ({ label: item.label, value: item.owners }))),
      chart('不同平台組合平均評論數', combos.map((item) => ({ label: item.label, value: item.reviews }))),
      chart('免費與付費遊戲平均好評率', freePaid)
    );
  }

  if (page === 'pricing') {
    const prices = rows.map((game) => num(game.Price));
    const paid = rows.filter((game) => num(game.Price) > 0);
    const discountedPaid = paid.filter((game) => num(game.Discount) > 0);
    kpis.push(avg(rows, 'Price'), avg(paid, 'Price'), prices.length ? Math.max(...prices) : 0, avg(discountedPaid, 'Discount') / 100);
    const priceGroups = rowsFromGroups(rows, (game) => game.Price_Tier, (label, items) => ({
      label: ({ '$1-9': 'US$0.49–9.99', '$10-29': 'US$10–29.99', '$30-49': 'US$30–49.99', '$50+': 'US$50以上' })[label] || '免費',
      value: items.length, rate: avg(items, 'Positive_Rate'), minp: Math.min(...items.map((game) => num(game.Price)))
    })).sort((a, b) => a.minp - b.minp);
    const genreRows = rows.filter((game) => game.Primary_Genre !== null && game.Primary_Genre !== undefined)
      .reduce((acc, game) => {
        const key = game.Primary_Genre + '::' + game.Price_Tier;
        if (!acc.has(key)) acc.set(key, { genre: game.Primary_Genre, tier: game.Price_Tier, value: 0 });
        acc.get(key).value += 1;
        return acc;
      }, new Map());
    const genreData = [...genreRows.values()].sort((a, b) => String(a.genre).localeCompare(String(b.genre)));
    const tiers = ['免費', '$1-9', '$10-29', '$30-49', '$50+'];
    const genreNames = sortedUnique(genreData.map((item) => item.genre));
    const genreSeries = tiers.map((tier) => ({
      name: ({ '免費': '免費', '$1-9': 'US$0.49–9.99', '$10-29': 'US$10–29.99', '$30-49': 'US$30–49.99', '$50+': 'US$50以上' })[tier],
      data: genreNames.map((name) => genreData.find((item) => item.genre === name && item.tier === tier)?.value || 0)
    }));
    const scatter = [...paid].filter((game) => num(game.Discount) > 0)
      .sort(byNumberDesc('Total_Reviews')).slice(0, 500)
      .map((game) => ({ x: num(game.Discount), y: num(game.Total_Reviews) }));
    charts.push(
      chart('各價格區間遊戲數量', priceGroups),
      chart('不同價格區間平均好評率', priceGroups.map((item) => ({ label: item.label, value: item.rate }))),
      chart('付費遊戲折扣幅度與評論數關係', scatter, { type: 'scatter', wide: true, xName: '折扣（%）', yName: '玩家評論數' }),
      { title: '各遊戲分類價格區間分布', type: 'bar', wide: true, labels: genreNames, series: tiers.map((tier, index) => ({
        name: ({ '免費': '免費', '$1-9': 'US$0.49–9.99', '$10-29': 'US$10–29.99', '$30-49': 'US$30–49.99', '$50+': 'US$50以上' })[tier],
        data: genreNames.map((name) => genreData.find((item) => item.genre === name && item.tier === tier)?.value || 0)
      })), stacked: true, hint: '各分類不同價格區間的遊戲數量' }
    );
    const topPrice = [...priceGroups].sort(byNumberDesc('value'))[0];
    if (topPrice) insights.push('遊戲數量最多的價格區間為「' + topPrice.label + '」，共 ' + Number(topPrice.value).toLocaleString('zh-TW') + ' 款。');
  }

  if (page === 'reviews') {
    const totalReviews = sum(rows, 'Total_Reviews');
    const positive = sum(rows, 'Positive');
    kpis.push(totalReviews ? positive / totalReviews : 0, avg(rows, 'Positive_Rate'), positive, sum(rows, 'Negative'));
    const genres = rowsFromGroups(rows, (game) => game.Primary_Genre || '未分類', (label, items) => ({ label, value: avg(items, 'Positive_Rate') }))
      .sort((a, b) => num(b.value) - num(a.value));
    const years = rowsFromGroups(rows, (game) => game.Release_Year, (label, items) => ({ label, value: avg(items, 'Positive_Rate') }))
      .sort((a, b) => num(a.label) - num(b.label));
    const pn = rowsFromGroups(rows, (game) => game.Primary_Genre || '未分類', (label, items) => ({
      label, positive: sum(items, 'Positive'), negative: sum(items, 'Negative'), total: sum(items, 'Total_Reviews')
    })).sort((a, b) => num(b.total) - num(a.total)).slice(0, rankLimit);
    const scatter = [...rows].sort(byNumberDesc('Total_Reviews')).slice(0, 500)
      .map((game) => ({ x: num(game.Total_Reviews), y: num(game.Positive_Rate) }));
    const top = rows.filter((game) => num(game.Total_Reviews) >= 50)
      .sort((a, b) => num(b.Positive_Rate) - num(a.Positive_Rate) || num(b.Total_Reviews) - num(a.Total_Reviews) || num(a.AppID) - num(b.AppID))
      .slice(0, rankLimit)
      .map((game) => ({ AppID: game.AppID, label: game.Name, genre: game.Primary_Genre, rate: game.Positive_Rate, reviews: game.Total_Reviews, price: game.Price, Release_Date: game.Release_Date, Release_Year: game.Release_Year, Genres: game.Genres, Developers: game.Developers, Publishers: game.Publishers, Positive: game.Positive, Negative: game.Negative, Estimated_Owners: game.Estimated_Owners, Est_Owners_Mid: game.Est_Owners_Mid, Est_Revenue: game.Est_Revenue, Peak_CCU: game.Peak_CCU, Discount: game.Discount, Windows: game.Windows, Mac: game.Mac, Linux: game.Linux }));
    charts.push(
      chart('各分類平均好評率', genres.slice(0, rankLimit)),
      chart('各年度遊戲平均好評率變化', years, { type: 'line' }),
      { title: '各分類正面與負面評論數', labels: pn.map((item) => item.label), series: [{ name: '正面評論', data: pn.map((item) => item.positive) }, { name: '負面評論', data: pn.map((item) => item.negative) }] },
      chart('評論數與好評率關係', scatter, { type: 'scatter', wide: true, xName: '玩家評論數', yName: '好評率' }),
      { title: '高口碑遊戲排行榜', type: 'table', rows: top }
    );
    if (genres.length) insights.push('平均好評率最高的主要類型為「' + genres[0].label + '」。');
  }

  return {
    count: rows.length,
    kpis,
    kpiDefinitions: kpiDefinitions[page] || [],
    charts,
    insights,
    filters: Object.fromEntries(params)
  };
}

export async function staticApiFetch(input) {
  const rawUrl = typeof input === 'string' ? input : input.url;
  const url = new URL(rawUrl, window.location.href);
  const path = url.pathname;
  try {
    const all = await getGames();
    if (path.endsWith('/api/options') || path === '/api/options') {
      return jsonResponse({
        genres: sortedUnique(all.map((game) => game.Primary_Genre)),
        studios: sortedUnique(all.map((game) => game.Studio_Tier)),
        models: ['免費遊玩', '付費購買'],
        prices: Object.keys(PRICE_LABELS),
        platforms: ['Windows', 'Windows + Mac', 'Windows + Linux', 'Windows + Mac + Linux', 'Mac', 'Mac + Linux', 'Linux']
      });
    }
    const rows = filterGames(all, url.searchParams);
    if (path.endsWith('/api/search') || path === '/api/search') {
      const query = (url.searchParams.get('q') || '').trim().slice(0, 100).toLocaleLowerCase();
      if (query.length < 2) return jsonResponse({ items: [], count: 0 });
      const pageValue = Math.max(1, Math.min(10000, Math.floor(num(url.searchParams.get('page')) || 1)));
      const limitValue = Math.max(1, Math.min(50, Math.floor(num(url.searchParams.get('limit')) || 20)));
      const matching = rows.filter((game) => String(game.Name || '').toLocaleLowerCase().includes(query)).sort(compareName);
      const items = matching.slice((pageValue - 1) * limitValue, pageValue * limitValue).map((game) => ({
        AppID: game.AppID, Name: game.Name, Release_Year: game.Release_Year,
        Primary_Genre: game.Primary_Genre, Price: game.Price, Positive_Rate: game.Positive_Rate
      }));
      return jsonResponse({ items, page: pageValue, limit: limitValue, count: matching.length });
    }
    const detailMatch = path.match(/\/api\/games\/(\d+)$/);
    if (detailMatch) {
      const game = all.find((item) => num(item.AppID) === Number(detailMatch[1]));
      if (!game) return jsonResponse({ error: '找不到這款遊戲' }, 404);
      const fields = ['AppID', 'Name', 'Release_Date', 'Release_Year', 'Price', 'Primary_Genre', 'Genres', 'Developers', 'Publishers', 'Studio_Tier', 'Positive', 'Negative', 'Total_Reviews', 'Positive_Rate', 'Estimated_Owners', 'Est_Owners_Mid', 'Est_Revenue', 'Peak_CCU', 'Discount', 'Has_AI', 'Windows', 'Mac', 'Linux'];
      return jsonResponse(Object.fromEntries(fields.map((field) => [field, game[field]])));
    }
    const dashboardMatch = path.match(/\/api\/dashboard\/([^/]+)$/);
    if (dashboardMatch && PAGE_NAMES.has(dashboardMatch[1])) {
      return jsonResponse(dashboardData(dashboardMatch[1], rows, url.searchParams));
    }
    return jsonResponse({ error: '找不到 API' }, 404);
  } catch (error) {
    return jsonResponse({ error: error.message || '靜態資料載入失敗' }, 503);
  }
}
