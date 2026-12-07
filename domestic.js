// 국내 광고 소재 탭 (하위 A 세션 담당): 소재 갤러리·게임별 현황·아카이브·국내 PPT·데이터 로드(boot).
// 파일은 classic script로 순서대로 읽히고(common → domestic → global) 최상위 이름을 서로 공유합니다. 불러올 때 바로 실행되는 줄에서 다른 파일의 함수를 직접 넘기지 말고 () => fn() 으로 감싸세요.
Object.assign(SORTS, {
  gallery: [['last', '최근 노출순'], ['first', '최초 노출순'], ['days', '노출 일수순'], ['score', '집행 지수순 (기간×확장)']],
  games: [['avg', '평균 노출 긴순'], ['new', '7일 신규 많은순'], ['count', '소재 많은순'], ['latest', '최근 신규 소재순']],
  archive: [['recent', '최근 시작 월부터'], ['old', '오래된 월부터']],
});
Object.assign(TITLES, { gallery: '소재 갤러리', games: '게임별 현황', archive: '아카이브' });
Object.assign(VIEW_IDS, { gallery: 'Gallery', games: 'Games', archive: 'Archive' });
// rows from data.json are live (last 30 days); rows from archive.json have ended (live: false)
const statusOk = (r) => !st.status || (st.status === 'live') === (r.live !== false);

// Operating signals, estimated from exposure dates and group size (not performance).
// score = days × spread bonus (1 + 0.5·log2 n, at most ×3); "long" ranks within the same game, not across companies.
const SIG = {
  long: ['장수 소재', '같은 게임 소재 중 집행 지수 상위 20%이면서 30일 이상 노출'],
  grow: ['확장 중', '크기·캠페인별로 3건 이상 등록되어 14일 넘게 노출'],
  test: ['테스트 중', '최초 노출 14일 이내에 여러 건으로 등록'],
  burst: ['동시 런칭', '최근 30일 안에 같은 게임 소재 10건 이상이 같은 날 노출 시작'],
  back: ['재가동', '종료됐다가 최근 30일 안에 다시 노출되기 시작'],
};
const gameKey = (r) => r.game === '미분류' ? '미분류|' + r.co : r.game;
const kstDay = (s) => Math.floor((s + 9 * 3600) / DAY);
function computeSignals(rows, revived) {
  const byGame = new Map(), launches = new Map();
  rows.forEach((r) => {
    const n = Math.max(1, r.n || 1);
    r.score = Math.round((r.days || 0) * Math.min(3, 1 + 0.5 * Math.log2(n)));
    r.sigs = [];
    const k = gameKey(r);
    if (!byGame.has(k)) byGame.set(k, []);
    byGame.get(k).push(r);
    if (r.game !== '미분류') { const lk = r.game + '|' + kstDay(r.first); launches.set(lk, (launches.get(lk) || 0) + 1); }
  });
  byGame.forEach((list) => {
    if (list.length < 5) return;
    const cut = list.map((r) => r.score).sort((a, b) => b - a)[Math.max(0, Math.ceil(list.length * 0.2) - 1)];
    list.forEach((r) => { if (r.score >= cut && r.days >= 30) r.sigs.push('long'); });
  });
  rows.forEach((r) => {
    const n = r.n || 1, young = now - r.first <= 14 * DAY;
    if (n >= 3 && r.days > 14 && !young) r.sigs.push('grow');
    if (n >= 2 && young) r.sigs.push('test');
    // same-day batches of a few are routine; a recent drop of 10+ marks a launch or update campaign
    if (r.game !== '미분류' && now - r.first <= 30 * DAY && (launches.get(r.game + '|' + kstDay(r.first)) || 0) >= 10) r.sigs.push('burst');
    if (r.live !== false && revived[r.id]) r.sigs.push('back');
  });
}

function base(skipGenre, skipTags, skipSig) {
  const qs = searchTerms();
  return D.rows.filter((r) => statusOk(r) &&
    (skipSig || !st.sig || r.sigs.includes(st.sig)) &&
    (skipGenre || !st.genre || r.genre === st.genre) &&
    (skipTags || st.tags.every((t) => (r.tags || []).includes(t))) &&
    (!st.region || r.reg === st.region) &&
    (!st.device || (r.pf || []).includes(st.device)) &&
    (!st.company || r.co === st.company) &&
    (!st.game || r.game === st.game) &&
    (!st.type || r.type === st.type) &&
    (!st.preview || r.th) &&
    // exposure range (KST days): the creative ran at least one day inside [from, to]
    (!st.from || r.last >= dayStart(st.from)) && (!st.to || r.first < dayStart(st.to) + DAY) &&
    (!st.period || (st.period === 'new7' ? isNew(r, 7) : st.period === 'new14' ? isNew(r, 14) : (now - r.first) >= 60 * DAY)) &&
    (!qs.length || [r.game, r.app, r.head, r.ytTitle, r.co].some((t) => t && qs.some((q) => t.toLowerCase().includes(q)))));
}


function renderFilters() {
  drawSegs();
  drawRange();
  if (scopeOf() === 'gl') return renderFiltersGl();
  // genres and feature tags: the rail shows the top few (plus anything selected); "더보기" opens the full list beside it
  const g = count(base(true), 'genre');
  const genres = [...new Set(D.rows.map((r) => r.genre))].sort((a, b) => (a === '미분류') - (b === '미분류') || (g.get(b) || 0) - (g.get(a) || 0));
  const tc = new Map();
  base(false, true).forEach((r) => (r.tags || []).forEach((t) => tc.set(t, (tc.get(t) || 0) + 1)));
  const tagList = [...new Set([...tc.keys(), ...st.tags])].sort((a, b) => (tc.get(b) || 0) - (tc.get(a) || 0));
  FACETS.genre.items = [['', '전체', [...g.values()].reduce((a, c) => a + c, 0)]].concat(genres.map((x) => [x, x, g.get(x) || 0]));
  FACETS.tag.items = tagList.map((t) => [t, t, tc.get(t) || 0]);
  drawFacet('genre', $('genreChips'), RAIL_LIMIT);
  drawFacet('tag', $('tagChips'), RAIL_LIMIT);
  if (st.flyout) drawFlyout();
  const cos = D.companies.filter((c) => !st.region || c.reg === st.region).map((c) => [c.name, c.name]);
  opts($('fCompany'), cos, '전체 게임사', st.company); st.company = $('fCompany').value;
  const gm = count(D.rows.filter((r) => statusOk(r) && (!st.company || r.co === st.company) && (!st.genre || r.genre === st.genre) && (!st.region || r.reg === st.region)), 'game');
  opts($('fGame'), [...gm.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, k + ' (' + n + ')']), '전체 게임', st.game); st.game = $('fGame').value;
}
function renderSummary(rows) {
  $('sTotalK').textContent = st.view === 'games' && st.sig ? SIG[st.sig][0] : st.view === 'games' && st.style ? STYLES[st.style][0] + ' 게임 소재' : st.status === 'live' ? '집행 중 소재' : st.status === 'ended' ? '종료 소재' : '전체 소재';
  $('sTotal').textContent = rows.length.toLocaleString();
  const nw = rows.filter((r) => isNew(r, 7));
  $('sNew').textContent = nw.length.toLocaleString();
  const games = new Set(rows.filter((r) => r.game !== '미분류').map((r) => r.game));
  $('sGames').textContent = games.size.toLocaleString();
  const top = [...count(nw.filter((r) => r.game !== '미분류'), 'game').entries()].sort((a, b) => b[1] - a[1])[0];
  $('sTopK').textContent = top ? '신규 최다 게임 · ' + top[1] + '건' : '신규 최다 게임';
  $('sTop').textContent = top ? top[0] : '없음'; $('sTop').title = top ? top[0] : '';
  $('cntGallery').textContent = rows.length.toLocaleString();
  $('cntGames').textContent = games.size.toLocaleString();
  $('cntArchive').textContent = D.rows.length.toLocaleString();
}

// thumbnail sets per company: c{idx} for live cards, a{idx} for ended (archived) cards
function loadThumbs(set) {
  if (thumbLoads[set]) return thumbLoads[set];
  thumbLoads[set] = fetch('thumbs/' + set + '.json').then((r) => r.ok ? r.json() : {}).catch(() => ({})).then((m) => { thumbs[set] = m; return m; });
  return thumbLoads[set];
}
const coIdx = (name) => (D.companies.find((c) => c.name === name) || {}).idx;
// thumbnails follow the file a card came from: archive.json rows use a{idx}, data.json rows c{idx}
// (data.json can also hold ended cards when collected with a wider window)
const thumbSet = (r) => (r.arc ? 'a' : 'c') + coIdx(r.co);

function card(r) {
  const ended = r.live === false;
  const c = el('article', ended ? 'card ended' : 'card');
  c.style.setProperty('--hue', hue(r.genre));
  const t = el('div', 'thumb');
  const idx = thumbSet(r);
  const putImg = () => {
    const src = r.th && thumbs[idx] && thumbs[idx][r.th]; t.textContent = '';
    if (src) { const i = new Image(); i.alt = r.game + ' 소재'; i.loading = 'lazy'; i.src = src; t.append(i); }
    else t.append(el('span', 'ph', r.th ? '불러오는 중' : '미리보기 없음 (투명성 센터에서 확인)'));
    if (ended) { const e = el('span', 'endtag', '종료'); e.title = '마지막 노출 후 ' + ((D && D.endDays) || 7) + '일 넘게 노출되지 않아 종료로 본 소재입니다 (다시 노출되면 노출 중으로 돌아옵니다)'; t.append(e); }
    else if (isNew(r, 7)) t.append(el('span', 'badge', 'NEW'));
    t.append(el('span', 'typetag', r.type));
    if (r.n > 1) { const g = el('span', 'grouptag', (r.type === '이미지' ? '사이즈 ' : '등록 ') + r.n + '건 묶음'); g.title = r.type === '이미지' ? '같은 소재를 배너 크기별로 등록한 것을 하나로 묶었습니다' : '같은 영상을 여러 캠페인에 등록한 것을 하나로 묶었습니다'; t.append(g); }
  };
  putImg();
  if (r.th && !thumbs[idx]) loadThumbs(idx).then(putImg);
  const b = el('div', 'body');
  b.append(el('div', 'game', r.game === '미분류' ? (r.app || '미분류') : r.game));
  const m = el('div', 'meta'); m.append(el('span', 'gtag', r.genre));
  if (r.inferred) { const inf = el('span', 'itag', '추정'); inf.title = '같은 광고 계정의 다른 소재로 게임을 추정했습니다'; m.append(inf); }
  m.append(el('span', null, r.co));
  if (r.pf && r.pf.length) m.append(el('span', 'pftag', r.pf.join(' · ')));
  b.append(m);
  if (r.sigs.length) {
    const sl = el('div', 'sigline');
    r.sigs.forEach((s) => { const x = el('span', 'sig ' + s, SIG[s][0]); x.title = SIG[s][1] + ' · 장기 집행 지수 ' + r.score; sl.append(x); });
    b.append(sl);
  }
  if (r.tags && r.tags.length) b.append(el('div', 'tagline', r.tags.map((x) => '#' + x).join(' ')));
  const copy = r.head || r.ytTitle; if (copy) b.append(el('div', 'copy', copy));
  b.append(el('div', 'dates', fmtDate(r.first) + ' → ' + fmtDate(r.last) + ' · ' + r.days + '일'));
  const l = el('div', 'links');
  const a1 = el('a', null, '투명성 센터'); a1.href = 'https://adstransparency.google.com/advertiser/' + r.adv + '/creative/' + r.id + '?region=KR'; a1.target = '_blank'; a1.rel = 'noopener'; l.append(a1);
  if (r.yt) { const a2 = el('a', null, '유튜브'); a2.href = 'https://www.youtube.com/watch?v=' + r.yt; a2.target = '_blank'; a2.rel = 'noopener'; l.append(a2); }
  b.append(l); c.append(t, b);
  return c;
}

function renderGallery(rows) {
  const key = st.sorts.gallery;
  const sorted = rows.slice().sort((a, b) => b[key] - a[key]);
  const g = $('grid'); g.textContent = '';
  if (!sorted.length) g.append(el('div', 'empty', '조건에 맞는 소재가 없습니다. 필터를 줄여 보세요.'));
  sorted.slice(0, st.shown).forEach((r) => g.append(card(r)));
  $('more').hidden = sorted.length <= st.shown;
  $('more').textContent = '더 보기 (' + (sorted.length - st.shown).toLocaleString() + '건 남음)';
}

// Games view. Two separate lenses:
//   운영 스타일 (game level): how the game rotates creatives overall: 장기 집행형 / 단기 교체형 / 균형형 / 판단 보류
//   소재 신호 (creative level): games with at least one creative showing the signal (장수 소재, 확장 중, ...)
const STYLES = {
  long: ['장기 집행형', 's2', '최근 2주 신규 비중 20% 이하이면서 평균 노출 45일 이상'],
  short: ['단기 교체형', 's1', '최근 2주 신규 비중 50% 이상'],
  balanced: ['균형형', 's3', '장기 집행형·단기 교체형 어느 쪽에도 해당하지 않음'],
  hold: ['판단 보류', '', '소재가 5건 미만이라 판단하지 않음'],
};
function aggregateGames(rows) {
  const m = new Map();
  rows.forEach((r) => {
    const k = gameKey(r);
    const o = m.get(k) || { key: k, game: r.game, co: r.co, genre: r.genre, n: 0, nw: 0, n14: 0, v: 0, i: 0, sumDays: 0, long: 0, sig: {}, burst: new Map(), latest: 0 };
    o.n++; if (isNew(r, 7)) o.nw++; if (isNew(r, 14)) o.n14++; if (r.type === '영상') o.v++; if (r.type === '이미지') o.i++;
    o.sumDays += r.days || 0; if (r.sigs.includes('long')) o.long++;
    Object.keys(SIG).forEach((s) => { if (r.sigs.includes(s)) o.sig[s] = (o.sig[s] || 0) + 1; });
    if (r.sigs.includes('burst')) { const d = kstDay(r.first); o.burst.set(d, (o.burst.get(d) || 0) + 1); }
    o.latest = Math.max(o.latest, r.first);
    m.set(k, o);
  });
  const all = [...m.values()];
  all.forEach((o) => { o.avg = Math.round(o.sumDays / o.n); o.style = styleOf(o); });
  return all;
}
const pickGames = (all, style = st.style, sig = st.sig) => all.filter((o) => (!style || o.style === style) && (!sig || o.sig[sig]));
// counts identified games only, the same basis as the summary strip's game count
const nGames = (list) => list.filter((o) => o.game !== '미분류').length;

function renderGames(all, games) {
  const segBtn = (box, v, label, n, cls, title, on, pick) => {
    const b = el('button', cls || null); b.type = 'button';
    if (title) b.title = title;
    if (v) b.append(el('span', 'dot'));
    b.append(label, el('span', 'n', String(n)));
    b.setAttribute('aria-pressed', String(on));
    b.onclick = pick;
    box.append(b);
  };
  const styleBox = $('styleSeg'); styleBox.textContent = '';
  [['', '전체']].concat(Object.entries(STYLES).map(([k, v]) => [k, v[0]])).forEach(([v, label]) => {
    segBtn(styleBox, v, label, nGames(pickGames(all, v, st.sig)), v ? 'st-' + v : '', v ? STYLES[v][2] : '', st.style === v, () => { st.style = v; render(); });
  });
  const sigBox = $('sigSeg'); sigBox.textContent = '';
  [['', '전체']].concat(Object.entries(SIG).map(([k, v]) => [k, v[0]])).forEach(([v, label]) => {
    segBtn(sigBox, v, label, nGames(pickGames(all, st.style, v)), '', v ? SIG[v][1] : '', st.sig === v, () => {
      // a signal sorts by its count; dropping it goes back to the style's natural order
      if (v) st.sorts.games = 'sig'; else if (st.sorts.games === 'sig') st.sorts.games = 'avg';
      st.sig = v; render();
    });
    if (v) sigBox.lastChild.style.setProperty('--hue', 'var(--sig-' + v + ')');
  });
  const sg = st.sig;
  fillSort();
  renderLens(games);
  const head = $('gameHead'); head.textContent = '';
  const hr = document.createElement('tr');
  [['게임'], ['게임사'], ['장르'], ['운영 스타일']].concat(sg ? [[SIG[sg][0] + ' 소재', 'num']] : [], [['소재 수', 'num'], ['7일 신규', 'num'], ['평균 노출', 'num'], ['영상', 'num'], ['이미지', 'num'], ['최근 신규 소재', 'num']])
    .forEach(([t, c]) => hr.append(el('th', c || null, t)));
  head.append(hr);
  const tb = $('gameRows'); tb.textContent = '';
  const GSORT = { sig: (a, b) => (b.sig[sg] || 0) - (a.sig[sg] || 0) || b.n - a.n, new: (a, b) => b.nw - a.nw || b.n - a.n, count: (a, b) => b.n - a.n, avg: (a, b) => b.avg - a.avg || b.n - a.n, latest: (a, b) => b.latest - a.latest };
  const key = st.sorts.games === 'sig' && !sg ? 'avg' : st.sorts.games;
  games.sort(GSORT[key]).forEach((o) => {
    const tr = document.createElement('tr');
    tr.append(el('td', null, o.game), el('td', null, o.co));
    const gt = el('td'); const sp = el('span', 'gtag', o.genre); sp.style.setProperty('--hue', hue(o.genre)); gt.append(sp); tr.append(gt);
    const stl = el('td'); stl.append(el('span', 'style ' + STYLES[o.style][1], STYLES[o.style][0])); tr.append(stl);
    if (sg) tr.append(el('td', 'num hot', String(o.sig[sg])));
    tr.append(el('td', 'num', String(o.n)), el('td', o.nw ? 'num hot' : 'num', String(o.nw)), el('td', 'num', o.avg + '일'), el('td', 'num', String(o.v)), el('td', 'num', String(o.i)), el('td', 'num', fmtDate(o.latest)));
    tr.onclick = () => openGame(o);
    tb.append(tr);
  });
  // summary cards = the table's first six identified games, in the table's order, so both follow the signal and sort
  const box = $('insights'); box.textContent = '';
  games.filter((o) => o.game !== '미분류').slice(0, 6).forEach((o) => {
    const c = el('button', 'ins'); c.type = 'button'; c.style.setProperty('--hue', hue(o.genre)); c.style.cursor = 'pointer'; c.style.textAlign = 'left'; c.style.font = 'inherit'; c.style.color = 'inherit';
    const h = el('b', null, o.game + ' '); h.append(el('span', 'style ' + STYLES[o.style][1], STYLES[o.style][0])); c.append(h);
    c.append(el('p', null, insightText(o)));
    c.onclick = () => openGame(o);
    box.append(c);
  });
}
// How to read each lens, and the combinations that say something more than the two parts
const STYLE_READ = {
  long: '검증된 소재를 길게 쓰는 운영으로 볼 수 있어요.',
  short: '새 소재를 자주 갈아 끼우는 운영이에요. 테스트·이벤트 소재 비중이 높은 편이에요.',
  balanced: '오래 쓰는 소재와 새 소재를 함께 돌리는 운영이에요.',
  hold: '소재가 적어 운영 패턴을 판단하기는 일러요.',
};
const SIG_READ = {
  long: '그 게임 안에서 가장 오래·넓게 쓰인 소재로, 주력 소재 후보예요.',
  grow: '여러 크기·캠페인으로 넓혀 집행 중이라, 반응이 좋아 물량을 늘린 소재로 추정돼요.',
  test: '나온 지 얼마 안 됐는데 여러 버전으로 등록돼, 테스트 단계로 추정돼요.',
  burst: '한날 대량 등록돼, 업데이트·이벤트에 맞춘 일괄 런칭으로 추정돼요.',
  back: '끝났다가 다시 노출돼, 시즌·복귀 프로모션용 재활용 소재로 추정돼요.',
};
const COMBO_READ = {
  'long|long': '오래 유지하는 게임의 대표 소재 → 장기 주력 소재예요.',
  'long|grow': '오래 쓰는 게임이 물량까지 늘리는 소재 → 가장 확실하게 검증된 소재일 가능성이 높아요.',
  'long|test': '평소 소재를 오래 쓰는 게임이 새 소재를 시험 중 → 소재 리프레시를 준비하는 신호일 수 있어요.',
  'long|burst': '평소 교체가 적은 게임의 대량 런칭 → 대형 업데이트·시즌 시작 신호일 수 있어요.',
  'long|back': '오래 쓰던 게임이 끝난 소재를 다시 꺼냄 → 효과가 확인된 소재를 재활용하는 것으로 보여요.',
  'short|long': '자주 바꾸는 와중에도 교체하지 않고 남긴 소재 → 검증된 핵심 소재일 가능성이 높아요.',
  'short|grow': '빠르게 바꾸는 중에 물량을 늘린 소재 → 테스트를 통과한 소재로 추정돼요.',
  'short|test': '빠른 교체에 다버전 등록까지 → 테스트 중심으로 운영하는 게임이에요.',
  'short|burst': '자주 바꾸면서 한날 대량 런칭 → 이벤트 단위로 소재를 통째로 교체하는 운영이에요.',
  'short|back': '새 소재 위주인데 예전 소재를 다시 씀 → 반응 좋았던 소재를 재투입한 것으로 보여요.',
  'balanced|long': '장·단기 소재를 섞어 쓰는 게임의 고정 소재 → 운영의 축이 되는 소재예요.',
  'balanced|grow': '장·단기를 섞어 쓰는 게임이 물량을 늘린 소재 → 다음 주력 소재 후보예요.',
};
function renderLens(games) {
  const box = $('lensBox'); box.textContent = '';
  const row = (label, cls, ...parts) => { const d = el('div', 'row' + (cls ? ' ' + cls : '')); const p = el('p'); p.append(...parts); d.append(el('span', null, label), p); box.append(d); };
  const tag = (name, hue) => { const t = el('span', 'tagn', name); t.style.setProperty('--hue', hue); return t; };
  const hueOf = { long: 'var(--g3)', short: 'var(--new)', balanced: 'var(--live)', hold: 'var(--g0)' };
  const s = st.style, g = st.sig;
  const sigN = (k) => /소재$/.test(SIG[k][0]) ? SIG[k][0] : SIG[k][0] + ' 소재';
  if (s) row('운영 스타일', null, tag(STYLES[s][0], hueOf[s]), el('span', 'rule', '기준: ' + STYLES[s][2] + '. '), STYLE_READ[s]);
  else row('운영 스타일', null, tag('전체', 'var(--muted)'), el('span', 'rule', '운영 스타일과 관계없이 모든 게임을 봐요.'));
  if (g) row('소재 신호', null, tag(SIG[g][0], 'var(--sig-' + g + ')'), el('span', 'rule', '기준: ' + SIG[g][1] + '. '), SIG_READ[g]);
  else row('소재 신호', null, tag('전체', 'var(--muted)'), el('span', 'rule', '소재 신호로 거르지 않아요.'));
  // how the two combine
  if (s && g) {
    const read = s === 'hold' ? '소재가 적은 게임이라 신호는 참고용으로만 보세요.' : COMBO_READ[s + '|' + g] || STYLES[s][0] + ' 운영 안에서 ' + SIG[g][0] + ' 소재가 나타난 게임이에요.';
    row('조합 해석', 'read', el('b', null, STYLES[s][0] + ' 게임 중 ' + sigN(g) + '가 있는 게임. '), read);
  }
  // what came out, and in which order
  const ids = games.filter((o) => o.game !== '미분류'), nUn = games.length - ids.length;
  const nCre = ids.reduce((a, o) => a + (g ? o.sig[g] || 0 : o.n), 0);
  const sortLabel = (g && st.sorts.games === 'sig' ? SIG[g][0] + ' 많은순' : (SORTS.games.find(([k]) => k === st.sorts.games) || SORTS.games[0])[1]);
  const res = ids.length
    ? '게임 ' + ids.length + '개 · ' + (g ? sigN(g) + ' ' : '소재 ') + nCre + '건' + (nUn ? ' (게임 미분류 묶음 ' + nUn + '개는 표에만 표시)' : '')
      + ' · ' + sortLabel + ' · 요약 카드는 표 상위 6개 · 게임을 누르면 ' + (g ? '해당 소재만' : '그 게임 소재를') + ' 갤러리에서 봐요.'
    : '이 조합에 해당하는 게임이 없어요. 다른 스타일이나 신호를 골라 보세요.';
  row('결과', 'result', res);
}
function openGame(o) { st.company = o.co; $('fCompany').value = o.co; st.game = o.game; setView('gallery'); render(); $('fGame').value = st.game; }
// operating style from the share of creatives started in the last 14 days and the average exposure length
function styleOf(o) {
  if (o.n < 5) return 'hold';
  const share = o.n14 / o.n;
  if (share >= 0.5) return 'short';
  if (share <= 0.2 && o.avg >= 45) return 'long';
  return 'balanced';
}
function insightText(o) {
  const pct = (x) => Math.round(x * 100) + '%';
  const sg = st.sig, parts = [];
  // the selected signal leads, then the game's overall pattern
  if (sg) parts.push(SIG[sg][0] + ' 소재 ' + (o.sig[sg] || 0) + '건 (전체 ' + o.n + '건 중 ' + pct((o.sig[sg] || 0) / o.n) + ').');
  parts.push((sg ? '' : '소재 ' + o.n + '건 중 ') + '최근 2주 신규 ' + pct(o.n14 / o.n) + ', 평균 노출 ' + o.avg + '일.');
  const vs = o.v / o.n;
  parts.push(vs >= 0.7 ? '영상 위주(' + pct(vs) + ').' : vs <= 0.3 ? '이미지 위주(이미지 ' + pct(o.i / o.n) + ').' : '영상·이미지 병행.');
  if (!sg && o.long) parts.push('장수 소재 ' + o.long + '건.');
  const top = [...o.burst.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
  if (top && (!sg || sg === 'burst')) { const d = new Date(top[0] * DAY * 1000); parts.push((d.getUTCMonth() + 1) + '/' + d.getUTCDate() + ' 소재 ' + top[1] + '건 동시 시작.'); }
  return parts.join(' ');
}

// Archive: every card the dashboard has shown, by month of first exposure (newest month first)
function renderArchive(rows) {
  const live = D.rows.filter((r) => r.live !== false).length, ended = D.rows.length - live;
  const h = $('archHead'); h.textContent = '';
  const stat = (k, v, cls) => { const s = el('div', cls); s.append(el('b', null, v), el('span', null, k)); return s; };
  h.append(stat('누적 보관', D.rows.length.toLocaleString()), stat('노출 중', live.toLocaleString(), 'on'), stat('종료', ended.toLocaleString()));
  if (ARC.since) h.append(el('span', null, fmtDate(ARC.since) + '부터 보관'));
  const box = $('archMonths'); box.textContent = '';
  if (!rows.length) { box.append(el('div', 'empty', '조건에 맞는 소재가 없습니다. 필터를 줄여 보세요.')); return; }
  const months = new Map();
  const dir = st.sorts.archive === 'old' ? -1 : 1;
  rows.slice().sort((a, b) => dir * (b.first - a.first)).forEach((r) => {
    const d = new Date(r.first * 1000), k = d.getFullYear() + '년 ' + (d.getMonth() + 1) + '월';
    if (!months.has(k)) months.set(k, []);
    months.get(k).push(r);
  });
  months.forEach((list, k) => {
    const sec = el('section', 'month');
    const h3 = el('h3', null, k + ' 시작');
    const nEnded = list.filter((r) => r.live === false).length;
    h3.append(el('small', null, list.length.toLocaleString() + '건 · 노출 중 ' + (list.length - nEnded).toLocaleString() + ' · 종료 ' + nEnded.toLocaleString()));
    const g = el('div', 'grid');
    const open = st.openMonths[k];
    list.slice(0, open ? list.length : 12).forEach((r) => g.append(card(r)));
    sec.append(h3, g);
    if (list.length > 12) {
      const b = el('button', 'btn', open ? '접기' : '이 달 소재 모두 보기 (' + (list.length - 12).toLocaleString() + '건 더)'); b.type = 'button';
      b.onclick = () => { st.openMonths[k] = !open; render(); };
      sec.append(b);
    }
    box.append(sec);
  });
}

// Active conditions in narrowing order (same order as the rail); each pill drops its condition
const defaultStatus = () => st.view === 'archive' ? '' : 'live';
function renderActive(rows, sigRows) {
  const bar = $('activeBar'); bar.textContent = '';
  const what = st.status === 'live' ? '노출 중 소재' : st.status === 'ended' ? '종료 소재' : '전체 소재';
  const cnt = el('span', 'count'); cnt.append(what + ' ', el('b', null, rows.length.toLocaleString()), '건');
  if (sigRows !== rows) {
    const lens = [st.style && STYLES[st.style][0] + ' 게임', st.sig && SIG[st.sig][0]].filter(Boolean).join(' · ');
    cnt.append(' 중 ' + lens + ' ', el('b', null, sigRows.length.toLocaleString()), '건');
  }
  bar.append(cnt);
  const pills = [];
  const add = (label, value, drop) => pills.push([label, value, drop]);
  // saved search terms show as chips under the search box, not here
  if (st.status !== defaultStatus()) add('노출 상태', st.status === 'live' ? '노출 중' : st.status === 'ended' ? '종료' : '전체', () => { st.status = defaultStatus(); });
  if (st.genre) add('장르', st.genre, () => { st.genre = ''; });
  st.tags.forEach((t) => add('특징', t, () => { st.tags = st.tags.filter((x) => x !== t); }));
  if (st.region) add('지역', st.region, () => { st.region = ''; });
  if (st.company) add('게임사', st.company, () => { st.company = ''; st.game = ''; });
  if (st.game) add('게임', st.game, () => { st.game = ''; });
  if (st.type) add('형식', st.type, () => { st.type = ''; });
  if (st.device) add('플랫폼', st.device === 'Console' ? '콘솔' : st.device, () => { st.device = ''; });
  if (st.from || st.to) add('노출 기간', rangeLabel(), () => { st.from = ''; st.to = ''; });
  if (st.period) add('신규·장기', $('fPeriod').selectedOptions[0].text, () => { st.period = ''; $('fPeriod').value = ''; });
  // in the games view the signal has its own selector above the table
  if (st.sig && st.view !== 'games') add('소재 신호', SIG[st.sig][0], () => { st.sig = ''; });
  if (!st.preview) add('미리보기', '없는 소재 포함', () => { st.preview = true; $('fPreview').checked = true; });
  if (pills.length) bar.append(el('span', 'sep'));
  pills.forEach(([label, value, drop]) => {
    const p = el('button', 'pill'); p.type = 'button'; p.title = label + ' 조건 해제';
    p.append(el('small', null, label), value, el('span', 'x', '×'));
    p.onclick = () => { drop(); st.shown = 60; render(); };
    bar.append(p);
  });
  if (pills.length) { const c = el('button', 'clear', '조건 모두 해제'); c.type = 'button'; c.onclick = clearConditions; bar.append(c); }
  if (st.view === 'games' && !st.sig) bar.append(el('span', 'hint', '게임을 누르면 그 게임의 소재만 갤러리에서 봅니다.'));
}
$('fPeriod').onchange = (e) => { st.period = e.target.value; st.shown = 60; render(); };
$('fPreview').onchange = (e) => { st.preview = e.target.checked; st.shown = 60; render(); };
$('more').onclick = () => { st.shown += 60; renderGallery(base(false)); };
$('tabGallery').onclick = () => go('gallery');
$('tabGames').onclick = () => go('games');
$('tabArchive').onclick = () => go('archive');
async function loadImages(rows) {
  if (!hiIndex) hiIndex = await getJSON('hires/index.json');
  const shards = new Set(rows.map((r) => r.type === '이미지' && r.th && hiIndex[r.th]).filter(Boolean));
  const sets = new Set(rows.filter((r) => r.th).map(thumbSet));
  await Promise.all([...[...shards].filter((s) => !hiShards[s]).map((s) => getJSON('hires/' + s + '.json').then((m) => { hiShards[s] = m; })),
    ...[...sets].map(loadThumbs)]);
}
function imageOf(r) {
  if (!r.th) return null;
  const s = hiIndex && hiIndex[r.th];
  if (r.type === '이미지' && s && hiShards[s] && hiShards[s][r.th]) return hiShards[s][r.th];
  const set = thumbs[thumbSet(r)];
  return (set && set[r.th]) || null;
}
// Near-duplicates: the same artwork re-cut for other sizes. Compared within one game by a 64-bin colour histogram
// (intersection) and a 64-bit difference hash. Mostly-white images (rendered text/responsive ads) look alike by colour,
// so they only match when the hash is nearly identical.
const fcv = document.createElement('canvas'), fcx = fcv.getContext('2d', { willReadFrequently: true });
const loadImg = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function featureOf(src) {
  const i = await loadImg(src); if (!i) return null;
  fcv.width = 32; fcv.height = 32; fcx.drawImage(i, 0, 0, 32, 32);
  const p = fcx.getImageData(0, 0, 32, 32).data, hist = new Float32Array(64); let white = 0;
  for (let k = 0; k < p.length; k += 4) { hist[(p[k] >> 6) * 16 + (p[k + 1] >> 6) * 4 + (p[k + 2] >> 6)] += 1 / 1024; if (p[k] > 225 && p[k + 1] > 225 && p[k + 2] > 225) white++; }
  fcv.width = 9; fcv.height = 8; fcx.drawImage(i, 0, 0, 9, 8);
  const q = fcx.getImageData(0, 0, 9, 8).data, lum = (o) => q[o] * 0.3 + q[o + 1] * 0.59 + q[o + 2] * 0.11, bits = [];
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bits.push(lum((y * 9 + x) * 4) > lum((y * 9 + x + 1) * 4));
  const ar = i.naturalWidth / i.naturalHeight;
  // Google-rendered responsive/text ads come back as mostly white or cream layouts (or thin strips) instead of artwork
  return { hist, bits, white: white / 1024 > 0.4, rendered: white / 1024 > 0.4 || ar > 5 || ar < 0.2 };
}
function similar(a, b) {
  let ham = 0, inter = 0;
  for (let k = 0; k < 64; k++) { if (a.bits[k] !== b.bits[k]) ham++; inter += Math.min(a.hist[k], b.hist[k]); }
  if (a.white || b.white) return ham <= 10;
  // a near-identical palette means the same art even when a wider crop moves things around (structure hash drifts)
  return ham <= 6 || inter >= 0.92 || (inter >= 0.88 && ham <= 16);
}
// walks the sorted list in chunks until `max` creatives are kept: image creatives that Google renders as
// responsive/text layouts are always left out; with `dedupe`, only the first of each look-alike group stays
async function pickRows(all, max, dedupe, status) {
  const kept = [], byGame = new Map(); let dropped = 0, rendered = 0;
  for (let i = 0; i < all.length && kept.length < max; i += 40) {
    const chunk = all.slice(i, i + 40); await loadImages(chunk);
    for (const r of chunk) {
      if (kept.length >= max) break;
      const src = imageOf(r), f = src && await featureOf(src);
      if (r.type === '이미지' && f && f.rendered) { rendered++; continue; }
      const k = gameKey(r), list = byGame.get(k) || [];
      const twin = dedupe && f && list.find((o) => o.f && similar(o.f, f));
      if (twin) { twin.r.dupes = (twin.r.dupes || 0) + 1; dropped++; continue; }
      r.dupes = 0; kept.push(r); list.push({ r, f }); byGame.set(k, list);
    }
    status.textContent = '소재 고르는 중… ' + kept.length + ' / ' + Math.min(max, all.length) + '건 (반응형·텍스트 광고 ' + rendered + '건' + (dedupe ? ', 중복 ' + dropped + '건' : '') + ' 제외)';
  }
  return { rows: kept, dropped, rendered };
}
const sizeOf = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok([i.naturalWidth || 16, i.naturalHeight || 9]); i.onerror = () => ok([16, 9]); i.src = src; });
// current conditions as short labels, in the rail's order
function condLabels() {
  const out = [];
  const terms = st.terms.concat(st.text.trim() ? [st.text.trim()] : []);
  if (terms.length) out.push('검색 ' + terms.map((t) => '"' + t + '"').join(' / '));
  out.push(st.status === 'live' ? '노출 중' : st.status === 'ended' ? '종료' : '노출 상태 전체');
  if (st.genre) out.push(st.genre);
  st.tags.forEach((t) => out.push('#' + t));
  if (st.region) out.push(st.region + ' 게임사');
  if (st.company) out.push(st.company);
  if (st.game) out.push(st.game);
  if (st.type) out.push(st.type);
  if (st.device) out.push(st.device === 'Console' ? '콘솔' : st.device);
  if (st.from || st.to) out.push('노출 ' + rangeLabel());
  if (st.period) out.push($('fPeriod').selectedOptions[0].text);
  if (st.sig) out.push(SIG[st.sig][0]);
  return out;
}
const exportRows = () => base(false).slice().sort((a, b) => b[st.sorts.gallery] - a[st.sorts.gallery]);
const sortLabel = () => (SORTS.gallery.find(([v]) => v === st.sorts.gallery) || ['', ''])[1];
// Groups for the deck, biggest first; rows inside keep the gallery sort. 'co-game' gives a company divider, then
// one run per game under it (game runs get no divider of their own, their header names company · game).
const GROUPS = { game: '게임별', co: '게임사별', 'co-game': '게임사 → 게임별' };
const gname = (r) => r.game === '미분류' ? '미분류 (' + r.co + ')' : r.game;
const nGamesIn = (rows) => new Set(rows.map(gname)).size;
function groupRows(rows, by) {
  if (by === 'game') return bucket(rows, gname).map(([k, list]) => ({ title: k, path: list[0].co + ' · ' + k, desc: list[0].co + ' · ' + list[0].genre + ' · 소재 ' + list.length + '건', rows: list, divider: true }));
  if (by === 'co') return bucket(rows, (r) => r.co).map(([k, list]) => ({ title: k, path: k, desc: '게임 ' + nGamesIn(list) + '종 · 소재 ' + list.length + '건', rows: list, divider: true }));
  if (by === 'co-game') return bucket(rows, (r) => r.co).flatMap(([co, list]) => [
    { title: co, path: co, desc: '게임 ' + nGamesIn(list) + '종 · 소재 ' + list.length + '건', rows: [], total: list.length, divider: true },
    ...bucket(list, gname).map(([k, gl]) => ({ title: k, sub: true, path: co + ' · ' + k, desc: '', rows: gl, divider: false }))]);
  return [{ title: '', path: '', rows, divider: false }];
}
async function buildDeck(rows, per, picked) {
  const skipped = [picked.rendered && '반응형·텍스트 광고 ' + picked.rendered + '건', picked.dropped && '비슷한 소재 ' + picked.dropped + '건'].filter(Boolean).join(', ');
  const pptx = new window.PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.title = '게임 광고 소재 모음';
  const conds = condLabels().join(' · ');
  const cover = pptx.addSlide(); cover.background = { color: P.rail };
  cover.addText('게임 광고 소재 모음', { x: 0.7, y: 2.2, w: 12, h: 0.9, fontFace: FONT, fontSize: 36, bold: true, color: 'FFFFFF' });
  cover.addText(conds, { x: 0.7, y: 3.15, w: 12, h: 0.6, fontFace: FONT, fontSize: 16, color: 'C9C6E8' });
  cover.addText('소재 ' + rows.length + '건' + (skipped ? ' (' + skipped + ' 제외)' : '') + ' · ' + sortLabel() + ' · 데이터 기준 ' + fmtDate(D.updated) + '\n출처: 구글 광고 투명성 센터(KR) · 게임 광고 센터. 노출 기간·묶음은 운영 추정치이며 성과 지표가 아닙니다.',
    { x: 0.7, y: 4.0, w: 12, h: 0.9, fontFace: FONT, fontSize: 12, color: 'A29FBD', valign: 'top' });
  const [cols, rws] = per === 4 ? [2, 2] : per === 9 ? [3, 3] : [3, 2];
  const X0 = 0.4, Y0 = 0.7, W = 12.53, H = 6.6, GAP = 0.22;
  const cw = (W - GAP * (cols - 1)) / cols, ch = (H - GAP * (rws - 1)) / rws;
  const capH = per === 9 ? 0.78 : 1.05;
  // pages: one run of slides per group (no group = one run); a divider slide opens each group
  const groups = groupRows(rows, picked.group), single = groups.length === 1 && !groups[0].title;
  if (!single) {
    const toc = pptx.addSlide();
    toc.addText('목차 · ' + (GROUPS[picked.group] || '') , { x: 0.6, y: 0.4, w: 12, h: 0.6, fontFace: FONT, fontSize: 22, bold: true, color: P.ink });
    const lines = groups.map((g) => ({ text: (g.sub ? '    ' : '') + g.title + '  ' + (g.total || g.rows.length) + '건', options: { fontSize: g.sub ? 11 : 12.5, bold: !g.sub, color: g.sub ? P.muted : P.ink, breakLine: true } }));
    const half = Math.ceil(lines.length / 2), colN = lines.length > 18 ? 2 : 1;
    for (let c = 0; c < colN; c++) toc.addText(colN === 1 ? lines : lines.slice(c * half, c * half + half), { x: 0.6 + c * 6.2, y: 1.2, w: 6, h: 5.9, fontFace: FONT, valign: 'top', paraSpaceAfter: 4 });
  }
  for (const g of groups) {
    if (!single && g.divider) {
      const dv = pptx.addSlide(); dv.background = { color: P.soft };
      dv.addShape('rect', { x: 0, y: 3.0, w: 0.25, h: 1.5, fill: { color: P.accent }, line: { color: P.accent } });
      dv.addText(g.title, { x: 0.7, y: 2.9, w: 12, h: 0.9, fontFace: FONT, fontSize: 32, bold: true, color: P.ink });
      dv.addText(g.desc, { x: 0.7, y: 3.8, w: 12, h: 0.6, fontFace: FONT, fontSize: 14, color: P.muted });
    }
    const pages = Math.ceil(g.rows.length / per), head = single ? conds : g.path;
    for (let p = 0; p < pages; p++) {
    const s = pptx.addSlide();
    s.addText(head, { x: X0, y: 0.15, w: 10.5, h: 0.4, fontFace: FONT, fontSize: 11, bold: true, color: P.ink });
    s.addText((p + 1) + ' / ' + pages, { x: 11.0, y: 0.15, w: 1.93, h: 0.4, fontFace: FONT, fontSize: 10, color: P.muted, align: 'right' });
    s.addShape('line', { x: X0, y: 0.58, w: W, h: 0, line: { color: P.line, width: 1 } });
    const page = g.rows.slice(p * per, p * per + per);
    for (let i = 0; i < page.length; i++) {
      const r = page[i], x = X0 + (i % cols) * (cw + GAP), y = Y0 + Math.floor(i / cols) * (ch + GAP), ih = ch - capH;
      s.addShape('rect', { x, y, w: cw, h: ih, fill: { color: P.soft }, line: { color: P.line, width: 0.75 } });
      const src = imageOf(r);
      if (src) {
        const [nw, nh] = await sizeOf(src);
        const k = Math.min((cw - 0.08) / nw, (ih - 0.08) / nh), w = nw * k, h = nh * k;
        s.addImage({ data: src.replace(/^data:/, ''), x: x + (cw - w) / 2, y: y + (ih - h) / 2, w, h });
      } else {
        s.addText('미리보기 없음 · 투명성 센터에서 확인', { x, y, w: cw, h: ih, fontFace: FONT, fontSize: 10, color: P.muted, align: 'center', valign: 'middle' });
      }
      const tagText = r.type + (r.n > 1 ? ' · ' + r.n + '건 묶음' : '') + (r.dupes ? ' · 비슷한 소재 +' + r.dupes : '') + (r.live === false ? ' · 종료' : '');
      s.addText(tagText, { x: x + 0.06, y: y + 0.06, w: Math.min(cw - 0.12, 0.2 + tagText.length * 0.1), h: 0.24, fontFace: FONT, fontSize: 8, bold: true, color: 'FFFFFF', fill: { color: r.live === false ? P.muted : P.accent }, margin: 2 });
      const name = r.game === '미분류' ? (r.app || '미분류') : r.game;
      const meta = r.co + ' · ' + r.genre + (r.tags && r.tags.length ? ' · ' + r.tags.slice(0, 3).map((t) => '#' + t).join(' ') : '');
      const when = fmtDate(r.first) + ' → ' + fmtDate(r.last) + ' · ' + r.days + '일' + (r.sigs && r.sigs.length ? ' · ' + r.sigs.map((g) => SIG[g][0]).join(', ') : '');
      const copy = r.head || r.ytTitle || (r.app && r.app !== name ? r.app : '');
      const lines = [
        { text: name, options: { fontSize: per === 9 ? 10 : 11.5, bold: true, color: P.ink, breakLine: true } },
        { text: meta, options: { fontSize: 8, color: P.muted, breakLine: true } },
        { text: when, options: { fontSize: 8, color: P.muted, breakLine: true } },
      ];
      if (copy && per !== 9) lines.push({ text: clip(copy, cols === 2 ? 90 : 56), options: { fontSize: 8, color: P.ink, italic: true, breakLine: true } });
      s.addText(lines, { x, y: y + ih + 0.04, w: cw - 0.9, h: capH - 0.04, fontFace: FONT, valign: 'top', margin: 1, fit: 'shrink' });
      s.addText('투명성 센터 ↗', { x: x + cw - 0.9, y: y + ih + 0.04, w: 0.9, h: 0.24, fontFace: FONT, fontSize: 7.5, color: P.accent, align: 'right', margin: 1,
        hyperlink: { url: 'https://adstransparency.google.com/advertiser/' + r.adv + '/creative/' + r.id + '?region=KR' } });
    }
    $('xStatus').textContent = '슬라이드 만드는 중… ' + g.title + ' ' + (p + 1) + ' / ' + pages;
    }
  }
  return pptx.write({ outputType: 'blob' });
}
async function runExport() {
  if (xMode === 'gl') return runExportGl();
  const go = $('xGo'), status = $('xStatus');
  const per = +$('xPer').value, max = +$('xMax').value;
  const all = exportRows(), dedupe = $('xDedupe').checked;
  go.disabled = true; go.dataset.busy = '1';
  try {
    status.textContent = '이미지 불러오는 중…';
    // when splitting by game/company, take creatives in turn from each group so the cap does not swallow one group whole
    const by = $('xGroup').value;
    const order = by ? interleave(all, by === 'game' ? gname : (r) => r.co) : all;
    const [, picked] = await Promise.all([loadPptx(), pickRows(order, max, dedupe, status)]);
    const rows = picked.rows, note = (picked.rendered ? ' · 반응형·텍스트 광고 ' + picked.rendered + '건 제외' : '') + (picked.dropped ? ' · 비슷한 소재 ' + picked.dropped + '건 제외' : '') + (all.length - picked.dropped - picked.rendered > max ? ' · 상위 ' + max + '건까지' : '');
    picked.group = $('xGroup').value;
    const blob = await buildDeck(rows, per, picked);
    const d = new Date(D.updated * 1000), ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    const tag = [...st.terms, st.company, st.game, st.genre, ...st.tags].filter(Boolean).slice(0, 3).join('_') || '전체';
    const gtag = picked.group ? '_' + GROUPS[picked.group].replace(/ → /, '_') : '';
    const filename = ('광고소재_' + tag + gtag + '_' + rows.length + '건_' + ymd).replace(/[\\/:*?"<>|]/g, '').slice(0, 120) + '.pptx';
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : undefined;
    if (dl) {
      status.textContent = '저장 창을 확인해 주세요.';
      try { await dl.save({ filename, data: blob }); status.textContent = '저장했습니다 · ' + rows.length + '건' + note; }
      catch (e) { status.textContent = e && e.code === 'declined' ? '저장을 취소했습니다.' : '저장하지 못했습니다 (' + ((e && e.code) || '오류') + ').'; }
    } else if (dl === null) {
      status.textContent = '이 화면에서는 파일 저장을 쓸 수 없습니다. claude.ai에서 열어 주세요.';
    } else {
      // outside claude.ai (local preview): a plain download link
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove();
      status.textContent = '저장했습니다 · ' + rows.length + '건' + note;
    }
  } catch (e) {
    console.error(e); status.textContent = (e && e.message) || 'PPT를 만들지 못했습니다.';
  } finally { go.disabled = false; delete go.dataset.busy; }
}
// data load and first render; called from index.html once every file is loaded
function boot() {
  const archive = fetch('archive.json').then((r) => r.ok ? r.json() : null).catch(() => null);
  Promise.all([fetch('data.json').then((r) => r.json()), archive]).then(([d, a]) => {
    if (a) { ARC = a; (a.rows || []).forEach((r) => { r.arc = true; }); d.rows = d.rows.concat(a.rows || []); }
    // tags/pf are lists; tolerate a single value written as a plain string
    const list = (v) => v == null ? [] : Array.isArray(v) ? v : [v];
    d.rows.forEach((r) => { r.tags = list(r.tags); r.pf = list(r.pf); });
    D = d; now = d.updated;
    computeSignals(d.rows, (a && a.revived) || {});
    // game names as suggestions for the search box
    const gl = $('gameList');
    [...new Set(d.rows.map((r) => r.game).filter((g) => g && g !== '미분류'))].sort((x, y) => x.localeCompare(y, 'ko')).forEach((g) => gl.append(new Option(g)));
    setView('gallery');
    const dt = new Date(d.updated * 1000);
    $('updated').textContent = fmtDate(d.updated) + ' ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0');
    $('coverage').textContent = '게임사 ' + d.companies.length + '곳 · 게임 ' + d.games.length + '종 추적' + (d.pending ? ' · 계정 ' + d.pending + '개 확인 대기' : '');
    if (d.pending) $('coverage').title = '이번 업데이트에서 아직 확인하지 못한 광고 계정입니다. 이 계정 소재는 마지막 확인 때 상태를 유지합니다.';
    render();
  }).catch((e) => { console.error(e); $('grid').append(el('div', 'empty', '데이터를 불러오지 못했습니다. 새로고침해 보세요.')); });
}
