// 공통 (마스터 세션 담당): 상태·필터 레일·탭 전환·검색·내보내기 대화상자. 두 탭에 같이 적용되는 것만 둡니다.
// 파일은 classic script로 순서대로 읽히고(common → domestic → global) 최상위 이름을 서로 공유합니다. 불러올 때 바로 실행되는 줄에서 다른 파일의 함수를 직접 넘기지 말고 () => fn() 으로 감싸세요.
const $ = (id) => document.getElementById(id);
const DAY = 86400;
let D = null, now = 0, ARC = { since: 0, total: 0 }, tmr;
const thumbs = {}, thumbLoads = {};
// Shared conditions (genre, tags, region, company, game, device, search, date range) carry across both categories;
// status/type/period/preview/sig apply to 국내 광고 소재 only, area/format/recent/sponsor/playable/lane to 글로벌 게임 콘텐츠 only.
const st = { status: 'live', genre: '', tags: [], flyout: null, sig: '', style: '', region: '', device: '', company: '', game: '', type: '', period: '', from: '', to: '', text: '', terms: [], preview: true,
  area: '', format: '', recent: '', sponsor: false, playable: true, lane: 'all',
  sorts: { gallery: 'last', games: 'avg', archive: 'recent', glnew: 'views', glhome: 'views', gltitles: 'region', glcompare: 'median', glgallery: 'date' }, cmpLane: '크리에이터', view: 'gallery', shown: 60, openMonths: {} };
// global content (site/global/contents.json, built by tools/build-global.py): loaded the first time a global view opens
let G = null, glLoad = null;
const REGIONS = ['한국', '일본', '대만', '북미', '유럽'];
const REGION_CODE = { '한국': 'kr', '일본': 'jp', '대만': 'tw', '북미': 'na', '유럽': 'eu' };
const glThumbs = {}, glThumbLoads = {};
const scopeOf = (v = st.view) => v.startsWith('gl') ? 'gl' : 'kr';
// one sort control in the same place for every view; its options follow the view
// each tab file adds its own views: Object.assign(SORTS / TITLES / VIEW_IDS, {...})
const SORTS = {};

// one hue per genre (related genres share one); unclassified and hardware stay neutral
const GENRE_HUE = { 'MMORPG': 1, 'RPG': 2, '전략(SLG)': 3, '슈팅': 4, '대전 격투': 4, 'AOS': 5, '어드벤처': 5, '스포츠': 6, '시뮬레이션': 6, '위치기반': 6,
  '카드/TCG': 7, '샌드박스/UGC': 7, '퍼즐/보드': 8, '캐주얼': 8, '소셜카지노': 3 };
const hue = (g) => 'var(--g' + (GENRE_HUE[g] || 0) + ')';

const fmtDate = (s) => { const d = new Date(s * 1000); return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0'); };
const isNew = (r, days) => now - r.first <= days * DAY;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
// rebuilds a select and keeps `cur` (the state's value) when it is still offered
function opts(sel, items, allLabel, cur) {
  sel.textContent = '';
  sel.append(new Option(allLabel, ''));
  items.forEach(([v, label]) => sel.append(new Option(label, v)));
  sel.value = items.some(([v]) => v === cur) ? cur : '';
}

// segmented controls in the rail
const SEGS = {
  status: ['segStatus', [['', '전체'], ['live', '노출 중'], ['ended', '종료']]],
  region: ['segRegion', [['', '전체'], ['국내', '국내'], ['해외', '해외']]],
  device: ['segDevice', [['', '전체'], ['PC', 'PC'], ['MO', 'MO'], ['Console', '콘솔']]],
  type: ['segType', [['', '전체'], ['영상', '영상'], ['이미지', '이미지'], ['기타', '기타']]],
  area: ['segArea', [['', '전체']].concat(REGIONS.map((r) => [r, r]))],
};
function drawSegs() {
  Object.entries(SEGS).forEach(([key, [id, items]]) => {
    const box = $(id); box.textContent = '';
    items.forEach(([v, label]) => {
      const b = el('button', null, label); b.type = 'button';
      b.setAttribute('aria-pressed', String(st[key] === v));
      b.onclick = () => { st[key] = v; if (key === 'region') { st.company = ''; st.game = ''; } st.shown = 60; render(); };
      box.append(b);
    });
  });
}

// saved terms plus what is being typed; a creative matches when any of them appears in its game, copy or company
// 'YYYY-MM-DD' (KST) <-> epoch seconds
const dayStart = (s) => Date.parse(s + 'T00:00:00+09:00') / 1000;
const isoDay = (sec) => new Date((sec + 9 * 3600) * 1000).toISOString().slice(0, 10);
const RANGES = [['7일', 7], ['30일', 30], ['90일', 90]];
// the quick select shows the preset that matches the dates, '직접 지정' for any other range, '전체 기간' for none
function drawRange() {
  $('fFrom').value = st.from; $('fTo').value = st.to;
  $('fFrom').classList.toggle('on', !!st.from); $('fTo').classList.toggle('on', !!st.to);
  const q = $('fQuick'); q.textContent = '';
  q.append(new Option('전체 기간', ''));
  let cur = st.from || st.to ? 'custom' : '';
  RANGES.forEach(([label, n]) => {
    const v = isoDay(now - (n - 1) * DAY) + '|' + isoDay(now);
    q.append(new Option('최근 ' + label, v));
    if (v === st.from + '|' + st.to) cur = v;
  });
  if (cur === 'custom') q.append(new Option('직접 지정', 'custom'));
  q.value = cur;
}
const rangeLabel = () => (st.from ? st.from.replace(/-/g, '.') : '처음') + ' ~ ' + (st.to ? st.to.replace(/-/g, '.') : '지금');
const searchTerms = () => st.terms.concat(st.text.trim() ? [st.text.trim()] : []).map((t) => t.toLowerCase());
function count(rows, key) { const m = new Map(); rows.forEach((r) => m.set(r[key], (m.get(r[key]) || 0) + 1)); return m; }

// items: [value, label, count]; genre is single choice, tags combine (AND)
const RAIL_LIMIT = 8;
const FACETS = {
  genre: { title: '장르 전체', note: '하나를 고르면 그 장르 소재만 남습니다.', items: [],
    isOn: (v) => st.genre === v, pick: (v) => { st.genre = v; closeFlyout(false); } },
  tag: { title: '특징 전체', note: '여러 개 고르면 모두 해당하는 소재만 남습니다. 고르는 동안 창이 열려 있습니다.', items: [],
    isOn: (v) => st.tags.includes(v), pick: (v) => { st.tags = st.tags.includes(v) ? st.tags.filter((x) => x !== v) : st.tags.concat(v); } },
};
function facetChip(key, [v, label, n]) {
  const f = FACETS[key];
  const b = el('button', 'chip'); b.type = 'button';
  if (key === 'genre' && v) { b.style.setProperty('--hue', hue(v)); b.append(el('span', 'dot')); }
  b.append(label, el('span', 'n', String(n)));
  b.setAttribute('aria-pressed', String(f.isOn(v)));
  b.onclick = () => { f.pick(v); st.shown = 60; render(); };
  return b;
}
function drawFacet(key, box, limit) {
  const items = FACETS[key].items; box.textContent = '';
  if (!items.length) { box.append(el('span', 'note', '선택한 조건에 해당하는 항목이 없습니다.')); return; }
  const shown = items.filter((it, i) => i < limit || FACETS[key].isOn(it[0]));
  shown.forEach((it) => box.append(facetChip(key, it)));
  if (items.length > shown.length) {
    const m = el('button', 'chip more', '더보기 +' + (items.length - shown.length)); m.type = 'button';
    m.setAttribute('aria-expanded', String(st.flyout === key)); m.setAttribute('aria-controls', 'flyout');
    m.onclick = (e) => { e.stopPropagation(); if (st.flyout === key) closeFlyout(); else { st.flyout = key; drawFlyout(); renderFilters(); } };
    box.append(m);
  }
}
function drawFlyout() {
  const f = FACETS[st.flyout], fl = $('flyout');
  $('flyTitle').textContent = f.title; $('flyNote').textContent = f.note;
  const box = $('flyChips'); box.textContent = '';
  f.items.forEach((it) => box.append(facetChip(st.flyout, it)));
  const r = $('side').getBoundingClientRect();
  fl.style.left = (r.right + 10) + 'px'; fl.style.top = Math.max(16, r.top) + 'px';
  fl.hidden = false;
}
function closeFlyout(redraw = true) {
  if (!st.flyout) return;
  st.flyout = null; $('flyout').hidden = true;
  if (redraw) renderFilters();
}
const TITLES = {}, VIEW_IDS = {};
function setView(v) {
  st.view = v;
  Object.entries(VIEW_IDS).forEach(([k, n]) => {
    $('tab' + n).setAttribute('aria-selected', String(k === v));
    $('view' + n).hidden = k !== v;
  });
  applyScope(scopeOf(v));
  $('viewTitle').textContent = TITLES[v];
  document.querySelector('.main').scrollTop = 0;
  fillSort();
}
// shows the category's tabs, rail sections, summary and tools; renumbers the visible rail sections 1, 2, 3…
function applyScope(sc) {
  const gl = sc === 'gl';
  $('scopeKr').setAttribute('aria-selected', String(!gl)); $('scopeGl').setAttribute('aria-selected', String(gl));
  $('subKr').hidden = gl; $('subGl').hidden = !gl;
  // the global tab has few titles, so genre·feature moves to the bottom of the rail there
  const gs = $('secGenre'), fp = $('fpanel');
  if (gl) fp.append(gs); else fp.insertBefore(gs, fp.querySelector('.fsec[data-scope="kr"]'));
  document.querySelectorAll('[data-scope]').forEach((e) => { e.hidden = e.dataset.scope !== sc; });
  let n = 0;
  document.querySelectorAll('#fpanel .fsec').forEach((s) => { if (s.hidden) return; s.classList.toggle('first', n === 0); s.querySelector('.fhead span').textContent = ++n; });
  $('brandSub').textContent = gl ? 'YouTube · 5개 권역' : 'by Google · KOR';
  $('deviceNote').textContent = gl ? '게임 사전의 출시 플랫폼 기준 (사전에 없으면 MO)' : '게임 출시 플랫폼 기준 (광고가 노출된 기기가 아님)';
  $('fText').placeholder = gl ? '게임명·영상 제목·채널·출연자 검색 → Enter로 추가 (여러 개 가능)' : '게임명·광고 문구 검색 → Enter로 추가 (여러 개 가능)';
  $('rangeLab').textContent = gl ? '게시일' : '노출 기간';
  $('rangeLab').parentElement.title = gl ? '이 기간에 게시된 콘텐츠' : '이 기간에 하루라도 노출된 소재';
  $('exportBtn').title = gl ? '지금 필터에 맞는 글로벌 콘텐츠를 PPT로 내보내기' : '지금 필터에 맞는 소재를 PPT로 내보내기';
}
// the games view offers "signal count" sorting only while a signal is selected
function fillSort() {
  const v = st.view, s = $('fSort'); s.textContent = '';
  const list = v === 'games' && st.sig ? [['sig', SIG[st.sig][0] + ' 많은순']].concat(SORTS.games) : SORTS[v];
  list.forEach(([val, label]) => s.append(new Option(label, val)));
  s.value = list.some(([val]) => val === st.sorts[v]) ? st.sorts[v] : list[0][0];
}

// the active bar's button clears the rail conditions and keeps the saved search terms; the rail's button clears everything
function clearConditions() {
  Object.assign(st, { status: defaultStatus(), genre: '', tags: [], sig: st.view === 'games' ? st.sig : '', region: '', device: '', company: '', game: '', type: '', period: '', from: '', to: '', preview: true, shown: 60,
    area: '', format: '', recent: '', sponsor: false, playable: true });
  $('fPeriod').value = ''; $('fPreview').checked = true; $('fRecent').value = ''; $('fSponsor').checked = false; $('fPlayable').checked = true; render();
}
function resetAll() {
  clearTimeout(tmr); st.text = ''; st.terms = []; $('fText').value = '';
  clearConditions();
}
function renderTerms() {
  const bar = $('termBar'); bar.textContent = '';
  bar.hidden = !st.terms.length;
  if (!st.terms.length) return;
  bar.append(el('span', 'tlabel', '검색어 ' + st.terms.length + '개 (하나라도 포함)'));
  st.terms.forEach((t) => {
    const b = el('button', 'term'); b.type = 'button'; b.title = '"' + t + '" 검색어 빼기';
    b.append(t, el('span', 'x', '×'));
    b.onclick = () => { st.terms = st.terms.filter((x) => x !== t); st.shown = 60; render(); };
    bar.append(b);
  });
  const c = el('button', 'termclear', '검색어 모두 지우기'); c.type = 'button';
  c.onclick = () => { st.terms = []; st.shown = 60; render(); $('fText').focus(); };
  bar.append(c);
}
function addTerm(raw) {
  const t = raw.trim();
  clearTimeout(tmr); st.text = ''; $('fText').value = '';
  if (t && !st.terms.some((x) => x.toLowerCase() === t.toLowerCase())) st.terms = st.terms.concat(t);
  st.shown = 60; render();
}

function render() {
  renderFilters();
  if (scopeOf() === 'gl') {
    const rows = baseGl(false, false, st.view !== 'glgallery');
    renderSummaryGl(rows); renderTerms(); renderActiveGl(rows);
    $('cntGlGallery').textContent = G ? (st.view === 'glgallery' ? rows : baseGl()).length.toLocaleString() : '';
    if (st.view === 'glgallery') renderGlGallery(rows);
    else if (st.view === 'gltitles') renderGlTitles(rows);
    else if (st.view === 'glcompare') renderGlCompare(rows);
    else renderGlTop(rows, st.view);
    return;
  }
  // the games view filters games (not creatives) by signal, so its counts use every creative
  const rows = st.view === 'games' ? base(false, false, true) : base(false);
  // in the games view the summary strip and count follow the selected signal too
  // in the games view the summary strip and count follow the selected style and signal
  let sigRows = rows, all, games;
  if (st.view === 'games') {
    all = aggregateGames(rows); games = pickGames(all);
    if (st.style || st.sig) { const keys = new Set(games.map((o) => o.key)); sigRows = rows.filter((r) => keys.has(gameKey(r)) && (!st.sig || r.sigs.includes(st.sig))); }
  }
  renderSummary(sigRows);
  renderTerms();
  renderActive(rows, sigRows);
  if (st.view === 'gallery') renderGallery(rows); else if (st.view === 'games') renderGames(all, games); else renderArchive(rows);
}

$('fCompany').onchange = (e) => { st.company = e.target.value; st.game = ''; st.shown = 60; render(); };
$('fGame').onchange = (e) => { st.game = e.target.value; st.shown = 60; render(); };
// a reversed range is swapped rather than emptying the results
const setRange = () => { let f = $('fFrom').value, t = $('fTo').value; if (f && t && f > t) [f, t] = [t, f]; st.from = f; st.to = t; st.shown = 60; render(); };
$('fFrom').onchange = setRange; $('fTo').onchange = setRange;
$('fQuick').onchange = (e) => { const v = e.target.value; if (v === 'custom') return; [st.from, st.to] = v ? v.split('|') : ['', '']; st.shown = 60; render(); };
$('fSort').onchange = (e) => { st.sorts[st.view] = e.target.value; render(); };
// typing filters live; Enter keeps the term as a chip and empties the box for the next one
$('fText').oninput = (e) => { clearTimeout(tmr); tmr = setTimeout(() => { st.text = e.target.value; st.shown = 60; render(); }, 200); };
// with a Korean IME the Enter that ends a syllable arrives while composing: add once the composition has settled
$('fText').onkeydown = (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (e.isComposing || e.keyCode === 229) e.target.addEventListener('compositionend', () => setTimeout(() => addTerm($('fText').value)), { once: true });
  else addTerm(e.target.value);
};
$('resetBtn').onclick = resetAll;
// the archive is about history, so its default status is 전체; the others default to 노출 중.
// A status left at the old view's default follows the new view's default; one the user picked stays.
// 게임별 현황 opens on 장기 집행; the other views have no signal control, so the tabs clear it
// (opening a game from the table keeps it, shown as a removable pill)
const go = (v) => { const keep = st.status !== defaultStatus(); setView(v); if (!keep) st.status = defaultStatus(); st.sig = ''; if (v === 'games') { st.style = 'long'; st.sorts.games = 'avg'; } st.shown = 60; render(); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFlyout(); });
document.addEventListener('pointerdown', (e) => { if (st.flyout && !e.target.closest('.flyout, .chip.more')) closeFlyout(); });
$('flyClose').onclick = () => closeFlyout();
window.addEventListener('resize', () => { if (st.flyout) drawFlyout(); });
// category tabs always open on their first view: 소재 갤러리 / 권역별 주요 소재
function goGl(v) { setView(v); st.shown = 60; render(); loadGlobal(); }
$('scopeKr').onclick = () => go('gallery');
$('scopeGl').onclick = () => goGl('glnew');
$('filterBtn').onclick = () => { const open = $('side').classList.toggle('open'); $('filterBtn').setAttribute('aria-expanded', String(open)); };

// ---------------- PPT export ----------------
// Exports the gallery basis (current filters, gallery sort) as a 16:9 deck built in the browser with PptxGenJS.
// Image creatives use site/hires (long side 800px, sharded, index.json: th -> shard); everything else the card thumbnails.
const PPTX_SRC = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
let pptxLoad = null, hiIndex = null;
const hiShards = {};
const getJSON = (u) => fetch(u).then((r) => r.ok ? r.json() : {}).catch(() => ({}));
function loadPptx() {
  if (window.PptxGenJS) return Promise.resolve();
  if (!pptxLoad) pptxLoad = new Promise((ok, bad) => {
    const s = document.createElement('script'); s.src = PPTX_SRC; s.onload = ok;
    s.onerror = () => { pptxLoad = null; bad(new Error('PPT 라이브러리를 불러오지 못했습니다.')); };
    document.head.append(s);
  });
  return pptxLoad;
}
// one dialog for both categories; the grouping choices, dedupe switch and note follow the category
const XGROUPS = {
  kr: [['game', '게임별'], ['co', '게임사별'], ['co-game', '게임사 → 게임별'], ['', '구분 없음']],
  gl: [['game', '게임별'], ['region', '권역별'], ['region-game', '권역 → 게임별'], ['', '구분 없음']],
};
const XNOTE = {
  kr: '구글이 문구를 조합해 만드는 반응형·텍스트 광고(흰 바탕 레이아웃)는 빠집니다. 이미지 소재는 중간 해상도(긴 변 800px), 영상 소재는 유튜브 썸네일로 들어갑니다. 각 소재에 게임·게임사·노출 기간·카피와 투명성 센터 링크가 붙습니다.',
  gl: '썸네일은 저장된 축소본(256×144)이라 크게 넣으면 흐릿할 수 있어 한 장에 6개 이상을 권합니다. 각 콘텐츠에 게임·권역·포맷·게시일·조회수·좋아요·댓글·제목과 유튜브 링크가 붙습니다.',
};
let xMode = 'kr';
function setExportMode(sc) {
  if (xMode === sc && $('xGroup').options.length) return;
  xMode = sc;
  const g = $('xGroup'); g.textContent = '';
  XGROUPS[sc].forEach(([v, l]) => g.append(new Option(l, v)));
  g.value = 'game';
  $('xDedupeRow').hidden = sc === 'gl';
  $('xNote').textContent = XNOTE[sc];
}
function openExport() {
  const gl = scopeOf() === 'gl';
  if (gl && !G) return;
  setExportMode(gl ? 'gl' : 'kr');
  const rows = gl ? exportRowsGl() : exportRows();
  $('xSummary').textContent = '';
  $('xSummary').append(gl ? '지금 필터에 맞는 콘텐츠 ' : '지금 필터에 맞는 소재 ', el('b', null, rows.length.toLocaleString()), '건 (' + (gl ? glSortLabel() : sortLabel()) + ')');
  const c = $('xConds'); c.textContent = '';
  (gl ? condLabelsGl() : condLabels()).forEach((t) => c.append(el('span', null, t)));
  $('xStatus').textContent = rows.length ? '' : (gl ? '내보낼 콘텐츠가' : '내보낼 소재가') + ' 없습니다. 필터를 줄여 보세요.';
  $('xGo').disabled = !rows.length;
  $('xdlg').hidden = false; $('xGo').focus();
}
const closeExport = () => { if (!$('xGo').dataset.busy) $('xdlg').hidden = true; };
const P = { ink: '1D1B2B', muted: '6A6782', line: 'E2E0EC', soft: 'F3F2F8', accent: '5A4FCF', rail: '221F36' };
const FONT = 'Malgun Gothic';
const clip = (s, n) => s && s.length > n ? s.slice(0, n - 1) + '…' : (s || '');
function bucket(rows, keyOf) {
  const m = new Map(); rows.forEach((r) => { const k = keyOf(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); });
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], 'ko'));
}
// round-robin over groups, keeping each group's own order
function interleave(rows, keyOf) {
  const lists = bucket(rows, keyOf).map(([, l]) => l), out = [];
  for (let i = 0; out.length < rows.length; i++) lists.forEach((l) => { if (i < l.length) out.push(l[i]); });
  return out;
}
async function saveDeck(blob, filename, done) {
  const status = $('xStatus');
  const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : undefined;
  if (dl) {
    status.textContent = '저장 창을 확인해 주세요.';
    try { await dl.save({ filename, data: blob }); status.textContent = '저장했습니다 · ' + done; }
    catch (e) { status.textContent = e && e.code === 'declined' ? '저장을 취소했습니다.' : '저장하지 못했습니다 (' + ((e && e.code) || '오류') + ').'; }
  } else if (dl === null) {
    status.textContent = '이 화면에서는 파일 저장을 쓸 수 없습니다. claude.ai에서 열어 주세요.';
  } else {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; document.body.append(a); a.click(); a.remove();
    status.textContent = '저장했습니다 · ' + done;
  }
}
$('exportBtn').onclick = () => { if (scopeOf() === 'gl' ? G : D) openExport(); };
$('xGo').onclick = () => runExport();
$('xCancel').onclick = closeExport; $('xClose').onclick = closeExport;
$('xdlg').addEventListener('click', (e) => { if (e.target === $('xdlg')) closeExport(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('xdlg').hidden) closeExport(); });
