// 글로벌 게임 콘텐츠 탭 (하위 B 세션 담당): 권역별 주요 (신규) 소재·타이틀 현황·권역·포맷 비교·콘텐츠 갤러리·글로벌 PPT.
// 파일은 classic script로 순서대로 읽히고(common → domestic → global) 최상위 이름을 서로 공유합니다. 불러올 때 바로 실행되는 줄에서 다른 파일의 함수를 직접 넘기지 말고 () => fn() 으로 감싸세요.
Object.assign(SORTS, {
  glnew: [['views', '조회수순']],
  glhome: [['views', '조회수순']],
  gltitles: [['region', '권역·구분순'], ['new', '7일 신규 많은순'], ['creator', '크리에이터 많은순']],
  glcompare: [['median', '조회수 중간값']],
  glgallery: [['date', '최신 게시순'], ['views', '조회수순'], ['likes', '좋아요순'], ['comments', '댓글순']],
});
Object.assign(TITLES, { glnew: '권역별 주요 신규 소재', glhome: '권역별 주요 소재', gltitles: '타이틀 현황', glcompare: '권역·포맷 비교', glgallery: '콘텐츠 갤러리' });
Object.assign(VIEW_IDS, { glnew: 'GlNew', glhome: 'GlHome', gltitles: 'GlTitles', glcompare: 'GlCompare', glgallery: 'GlGallery' });
function loadGlobal() {
  if (!glLoad) glLoad = fetch('global/contents.json').then((r) => r.json()).then((d) => {
    d.ref = d.rows.reduce((m, r) => (r.date > m ? r.date : m), '');
    d.fname = new Map(d.formats.map((f) => [f.format_id, f.name]));
    G = d;
    $('glUpdated').textContent = d.updated.replace(/-/g, '.') + ' 수치';
    $('glCoverage').textContent = '콘텐츠 ' + d.rows.filter((r) => !r.unavailable).length.toLocaleString() + '건 · 타이틀 ' + (d.titles ? d.titles.length : new Set(d.rows.map((r) => r.game)).size) + '개 (권역별)';
    const fd = $('glFormatDefs'); fd.textContent = '';
    d.formats.forEach((f) => { const p = el('p'); p.append(el('b', null, f.name), ' — ' + f.desc); fd.append(p); });
    if (scopeOf() === 'gl') render();
  }).catch((e) => { console.error(e); glLoad = null; $('glHomeNote').textContent = '글로벌 데이터를 불러오지 못했습니다. 새로고침해 보세요.'; });
  return glLoad;
}
function loadGlThumbs(code) {
  if (!glThumbLoads[code]) glThumbLoads[code] = fetch('global/thumbs/' + code + '.json').then((r) => r.ok ? r.json() : {}).catch(() => ({})).then((m) => { glThumbs[code] = m; return m; });
  return glThumbLoads[code];
}
// global content rows: same shared conditions as base(), plus the global-only ones; the home view ranks both lanes together
const glRows = () => (G ? G.rows : []);
function baseGl(skipGenre, skipTags, skipLane) {
  // 게시 시점 counts back from the newest post in the snapshot, not from today
  const qs = searchTerms(), ref = G ? G.ref : '';
  const within = (r, n) => ref && r.date && (Date.parse(ref) - Date.parse(r.date)) / 864e5 < n;
  return glRows().filter((r) => (!st.area || r.region === st.area) &&
    (skipGenre || !st.genre || r.genre === st.genre) &&
    (skipTags || st.tags.every((t) => (r.tags || []).includes(t))) &&
    (!st.region || r.co_reg === st.region) &&
    (!st.device || (r.pf || []).includes(st.device)) &&
    (!st.company || r.co === st.company) &&
    (!st.game || r.gk === st.game) &&
    (!st.format || r.format === st.format) &&
    (!st.sponsor || r.sponsored === true) &&
    (!st.playable || !r.unavailable) &&
    (skipLane || st.lane === 'all' || (st.lane === 'creator') === (r.source === '크리에이터')) &&
    (!st.from || r.date >= st.from) && (!st.to || r.date <= st.to) &&
    (!st.recent || within(r, st.recent === 'new7' ? 7 : 14)) &&
    (!qs.length || [r.game_ko, r.game_local, r.title, r.channel, r.models, r.co].some((t) => t && qs.some((q) => String(t).toLowerCase().includes(q)))));
}

// the same rail sections, counted on the global rows; before the data is connected a shared choice is kept as it is
function renderFiltersGl() {
  const keep = (v) => (v ? [[v, v]] : []);
  if (!G) {
    [$('genreChips'), $('tagChips')].forEach((b) => { b.textContent = ''; b.append(el('span', 'note', '글로벌 데이터를 연결하면 표시됩니다.')); });
    opts($('fCompany'), keep(st.company), '전체 게임사', st.company);
    opts($('fGame'), keep(st.game), '전체 게임', st.game);
    opts($('fFormat'), [], '전체 포맷', '');
    return;
  }
  // counts follow the view: the home ranks both lanes together, the gallery counts the chosen lane
  const both = st.view !== 'glgallery';
  const g = count(baseGl(true, false, both), 'genre');
  const genres = [...new Set(glRows().map((r) => r.genre))].sort((a, b) => (g.get(b) || 0) - (g.get(a) || 0));
  const tc = new Map();
  baseGl(false, true, both).forEach((r) => (r.tags || []).forEach((t) => tc.set(t, (tc.get(t) || 0) + 1)));
  FACETS.genre.items = [['', '전체', [...g.values()].reduce((a, c) => a + c, 0)]].concat(genres.map((x) => [x, x, g.get(x) || 0]));
  FACETS.tag.items = [...new Set([...tc.keys(), ...st.tags])].sort((a, b) => (tc.get(b) || 0) - (tc.get(a) || 0)).map((t) => [t, t, tc.get(t) || 0]);
  drawFacet('genre', $('genreChips'), RAIL_LIMIT);
  drawFacet('tag', $('tagChips'), RAIL_LIMIT);
  if (st.flyout) drawFlyout();
  const cos = [...new Set(glRows().filter((r) => !st.region || r.co_reg === st.region).map((r) => r.co))].sort((a, b) => a.localeCompare(b, 'ko'));
  opts($('fCompany'), cos.map((c) => [c, c]), '전체 게임사', st.company); st.company = $('fCompany').value;
  const gm = count(glRows().filter((r) => (!st.area || r.region === st.area) && (!st.company || r.co === st.company) && (!st.genre || r.genre === st.genre) && (!st.region || r.co_reg === st.region) && (!st.playable || !r.unavailable)), 'gk');
  opts($('fGame'), [...gm.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, k + ' (' + n + ')']), '전체 게임', st.game); st.game = $('fGame').value;
  // formats grouped as in the archive (공식 제작 / 플랫폼·현장 / 크리에이터), with counts under the other conditions
  const fc = count(glRows().filter((r) => (!st.area || r.region === st.area) && (!st.playable || !r.unavailable)), 'format');
  const fs = $('fFormat'); fs.textContent = ''; fs.append(new Option('전체 포맷', ''));
  [...new Set(G.formats.map((f) => f.group))].forEach((grp) => {
    const og = document.createElement('optgroup'); og.label = grp;
    G.formats.filter((f) => f.group === grp).forEach((f) => og.append(new Option(f.name + ' (' + (fc.get(f.format_id) || 0) + ')', f.format_id)));
    fs.append(og);
  });
  fs.value = G.fname.has(st.format) ? st.format : ''; st.format = fs.value;
}

// ---------------- 글로벌 게임 콘텐츠 ----------------
const fmtViews = (n) => { n = +n || 0; return n >= 1e8 ? (n / 1e8).toFixed(1).replace(/\.0$/, '') + '억' : n >= 1e4 ? (n / 1e4).toFixed(1).replace(/\.0$/, '') + '만' : n.toLocaleString(); };
const glSort = (rows) => { const k = st.sorts[st.view]; return rows.slice().sort((a, b) => k === 'date' ? String(b.date).localeCompare(String(a.date)) : (+b[k] || 0) - (+a[k] || 0)); };
function skelCard() {
  const c = el('article', 'card skel'); c.setAttribute('aria-hidden', 'true');
  const b = el('div', 'body'); b.append(el('div', 'bar w1'), el('div', 'bar w2'), el('div', 'bar w3'));
  c.append(el('div', 'thumb'), b); return c;
}
const durTxt = (s) => { s = +s || 0; if (!s) return ''; const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60; return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(x).padStart(2, '0') : m + ':' + String(x).padStart(2, '0'); };
// days between upload and the data's update date (at least 1, so a same-day upload averages over one day)
const glAge = (r) => (G && r.date ? Math.max(1, Math.round((Date.parse(G.updated) - Date.parse(r.date)) / 864e5)) : 1);
const isCreator = (r) => r.source === '크리에이터';
function glCard(r, daily) {
  const c = el('article', r.unavailable ? 'card ended' : 'card'); c.style.setProperty('--hue', hue(r.genre));
  const t = el('div', 'thumb'), code = REGION_CODE[r.region];
  const putImg = () => {
    const src = glThumbs[code] && glThumbs[code][r.yt]; t.textContent = '';
    if (src) { const i = new Image(); i.alt = (r.game_ko || '') + ' 콘텐츠'; i.loading = 'lazy'; i.src = src; t.append(i); }
    else t.append(el('span', 'ph', glThumbs[code] ? '썸네일 없음' : '불러오는 중'));
    if (r.unavailable) { const e = el('span', 'endtag', '재생 불가'); e.title = '2026-11-02 기준 유튜브에서 재생할 수 없는 영상입니다. 수치는 마지막 수집값입니다'; t.append(e); }
    else if (r.live) t.append(el('span', 'badge', 'LIVE'));
    t.append(el('span', 'typetag', r.region));
    const d = durTxt(r.length_sec); if (d) t.append(el('span', 'grouptag', d));
  };
  putImg();
  if (!glThumbs[code]) loadGlThumbs(code).then(putImg);
  const b = el('div', 'body');
  b.append(el('div', 'game', r.game_ko || r.game));
  const m = el('div', 'meta'); m.append(el('span', 'gtag', r.genre), el('span', null, r.co));
  if (r.pf && r.pf.length) m.append(el('span', 'pftag', r.pf.join(' · ')));
  b.append(m);
  const fl = el('div', 'sigline');
  if (r.format && G.fname.has(r.format)) { const f = el('span', 'sig test', G.fname.get(r.format)); f.title = '콘텐츠 포맷'; fl.append(f); }
  if (r.source !== '공식') fl.append(el('span', 'sig ' + (r.source === '크리에이터' ? 'grow' : 'back'), r.source));
  if (r.sponsored) { const s = el('span', 'sig burst', '협찬 표기'); s.title = '영상에 유료 광고 포함(협찬) 표기가 있습니다'; fl.append(s); }
  if (fl.childNodes.length) b.append(fl);
  if (r.tags && r.tags.length) b.append(el('div', 'tagline', r.tags.map((x) => '#' + x).join(' ')));
  if (r.title) { const ti = el('div', 'copy', r.title); ti.title = r.summary || r.title; b.append(ti); }
  const vw = el('div', 'views', String(r.date || '').replace(/-/g, '.') + ' 업로드 · 조회 ' + fmtViews(r.views) + ' · 좋아요 ' + fmtViews(r.likes) + ' · 댓글 ' + fmtViews(r.comments));
  if (daily) { const d = el('span', 'daily', ' · 일평균 ' + fmtViews(Math.round((+r.views || 0) / glAge(r)))); d.title = '조회수 ÷ 업로드 후 지난 일수(' + glAge(r) + '일)'; vw.append(d); }
  b.append(vw);
  const l = el('div', 'links');
  if (r.url) { const a = el('a', null, '유튜브'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; l.append(a); }
  if (r.channel_url) { const a = el('a', null, r.channel || '채널'); a.href = r.channel_url; a.target = '_blank'; a.rel = 'noopener'; a.style.overflow = 'hidden'; a.style.textOverflow = 'ellipsis'; a.style.whiteSpace = 'nowrap'; l.append(a); }
  else if (r.channel) l.append(el('span', 'note', r.channel));
  b.append(l); c.append(t, b);
  return c;
}
function renderSummaryGl(rows) {
  const has = !!G;
  $('gTotal').textContent = has ? rows.length.toLocaleString() : '—';
  $('gViews').textContent = has ? rows.filter((r) => glAge(r) <= 7).length.toLocaleString() : '—';
  $('gTitles').textContent = has ? new Set(rows.map((r) => r.gk || r.game)).size.toLocaleString() : '—';
  const cv = rows.filter(isCreator).map((r) => +r.views || 0);
  $('gTop').textContent = has && cv.length ? fmtViews(median(cv)) : '—';
}
const median = (a) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const engage = (r) => (+r.views ? ((+r.likes || 0) + (+r.comments || 0)) / +r.views : 0);
const pct = (x, d = 0) => (x * 100).toFixed(d) + '%';
const glLink = (r, text) => { const a = el('a', null, text || r.title || '(제목 없음)'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.title = (r.title || '') + ' · ' + (r.channel || ''); return a; };

// 타이틀 현황: the current title list (titles in contents.json) with what was collected for each; titles dropped at a reselection stay greyed
const SLOT_ORDER = { '인기': 0, '유동': 1, '신규': 2, '이전': 3 };
function renderGlTitles(rows) {
  const note = $('glTitlesNote'), tb = $('glTitleRows'); tb.textContent = '';
  if (!G) { note.textContent = '글로벌 콘텐츠를 불러오는 중입니다…'; return; }
  note.textContent = '수집 중인 타이틀과 타이틀별 수집 현황이에요. 인기는 월 1회, 신규는 매주 다시 골라요. 행을 누르면 그 타이틀 콘텐츠를 갤러리에서 봐요. 출시 칸의 전/후는 출시일 기준 업로드 수예요.';
  const list = (G.titles || []).filter((t) => !st.area || t.region === st.area).map((t) => Object.assign({}, t));
  const seen = new Set(list.map((t) => t.region + '|' + t.gk));
  // titles that have content but are no longer on the list
  rows.forEach((r) => { const k = r.region + '|' + r.gk; if (!seen.has(k) && (!st.area || r.region === st.area)) { seen.add(k); list.push({ region: r.region, gk: r.gk, game: r.game_local || r.gk, slot: '이전', pf: (r.pf || [''])[0] }); } });
  const stat = list.map((t) => {
    const rs = rows.filter((r) => r.region === t.region && r.gk === t.gk);
    const cr = rs.filter(isCreator), off = rs.filter((r) => !isCreator(r));
    const fc = new Map(); cr.forEach((r) => fc.set(r.format, (fc.get(r.format) || 0) + 1));
    const topF = [...fc.entries()].sort((a, b) => b[1] - a[1])[0];
    const rep = (cr.length ? cr : rs).slice().sort((a, b) => (+b.views || 0) - (+a.views || 0))[0];
    return { t, rs, n: rs.length, off: off.length, cr: cr.length, n7: rs.filter((r) => glAge(r) <= 7).length, topF, rep };
  });
  const k = st.sorts.gltitles;
  stat.sort((a, b) => k === 'new' ? b.n7 - a.n7 : k === 'creator' ? b.cr - a.cr
    : REGIONS.indexOf(a.t.region) - REGIONS.indexOf(b.t.region) || SLOT_ORDER[a.t.slot] - SLOT_ORDER[b.t.slot] || b.n - a.n);
  stat.forEach((s) => {
    const t = s.t, tr = el('tr', t.slot === '이전' ? 'prev' : null);
    const td = (x, c) => { const e = el('td', c); if (x instanceof Node) e.append(x); else e.textContent = x; tr.append(e); return e; };
    td(t.region); td(el('span', 'slot', t.slot)); td(t.pf === 'Console' ? '콘솔' : t.pf || '');
    const nm = td(t.gk); if (t.game && t.game !== t.gk) nm.title = t.game;
    let rel = '';
    if (t.release) {
      const pre = s.rs.filter((r) => r.date < t.release).length;
      rel = t.release.slice(5).replace('-', '/') + ' · 전 ' + pre + ' / 후 ' + (s.n - pre);
    }
    td(rel);
    td(s.off.toLocaleString(), 'num'); td(s.cr.toLocaleString(), 'num'); td(s.n7.toLocaleString(), 'num');
    td(s.topF ? (G.fname.get(s.topF[0]) || s.topF[0]) + ' ' + s.topF[1] : '—');
    const rp = td('', 'rep'); if (s.rep) rp.append(glLink(s.rep, fmtViews(s.rep.views) + ' · ' + (s.rep.title || '')));
    const stt = td('');
    if (t.slot === '이전') stt.append(el('span', 'st', '이전 수집'));
    else if (s.n < 3) stt.append(el('span', 'st warn', '수집 부족'));
    else if (t.release && t.release > G.updated) stt.append(el('span', 'st', '출시 전'));
    tr.style.cursor = 'pointer';
    tr.onclick = (e) => { if (e.target.closest('a')) return; st.area = t.region; st.game = t.gk; goGl('glgallery'); };
    tb.append(tr);
  });
}

// 권역·포맷 비교: format share and median views per region (one lane at a time), games collected in 2+ regions, most-engaging creator videos
function renderGlCompare(rows) {
  const note = $('glCompareNote');
  if (!G) { note.textContent = '글로벌 콘텐츠를 불러오는 중입니다…'; return; }
  note.textContent = '권역마다 어떤 콘텐츠가 통하는지 비교해요. 조회수는 합계 대신 중간값을 써요(광고로 키운 영상 몇 개에 휘둘리지 않게). 반응도 = (좋아요 + 댓글) ÷ 조회수. 5건 미만 칸은 흐리게 표시해요.';
  const regs = st.area ? [st.area] : REGIONS;
  const lane = st.cmpLane, inLane = (r) => (lane === '크리에이터') === isCreator(r);
  $('cmpCreator').setAttribute('aria-pressed', String(lane === '크리에이터')); $('cmpOfficial').setAttribute('aria-pressed', String(lane !== '크리에이터'));
  // A. region x format
  const lr = rows.filter(inLane);
  const fmts = G.formats.filter((f) => lr.some((r) => r.format === f.format_id));
  const tot = (rg) => lr.filter((r) => r.region === rg).length;
  const all = lr.length;
  $('cmpFmtNote').textContent = '칸: 비중 · 조회수 중간값 · 반응도 — 전체 평균보다 1.5배 이상 많은 포맷은 강조';
  const t = $('cmpFmt'); t.textContent = '';
  const hd = el('tr'); hd.append(el('th', null, '포맷')); regs.forEach((rg) => hd.append(el('th', null, rg + ' (' + tot(rg) + ')')));
  const th = el('thead'); th.append(hd); t.append(th);
  const tbd = el('tbody');
  fmts.forEach((f) => {
    const tr = el('tr'); tr.append(el('td', null, f.name));
    const base = lr.filter((r) => r.format === f.format_id).length / (all || 1);
    regs.forEach((rg) => {
      const cell = lr.filter((r) => r.region === rg && r.format === f.format_id), n = tot(rg);
      const td = el('td');
      if (!cell.length) { td.textContent = '—'; td.className = 'thin'; tr.append(td); return; }
      const share = cell.length / (n || 1);
      td.append(el('b', null, pct(share)), el('small', null, cell.length + '건 · ' + fmtViews(median(cell.map((r) => +r.views || 0))) + ' · ' + pct(median(cell.map(engage)), 1)));
      if (cell.length < 5) td.className = 'thin'; else if (regs.length > 1 && share >= base * 1.5) td.className = 'hi';
      td.title = rg + ' ' + f.name + ': ' + cell.length + '건 (권역 ' + lane + ' 콘텐츠의 ' + pct(share, 1) + ', 전체 평균 ' + pct(base, 1) + ')';
      tr.append(td);
    });
    tbd.append(tr);
  });
  t.append(tbd);
  // B. games collected in two or more regions
  const box = $('cmpGames'); box.textContent = '';
  const byG = new Map(); rows.forEach((r) => { if (!byG.has(r.gk)) byG.set(r.gk, []); byG.get(r.gk).push(r); });
  const multi = [...byG.entries()].filter(([, l]) => new Set(l.map((r) => r.region)).size >= 2).sort((a, b) => b[1].length - a[1].length);
  if (!multi.length) box.append(el('div', 'empty', '조건에 맞는 게임이 없어요.'));
  multi.forEach(([gk, l]) => {
    const c = el('div', 'cmpgame'), h = el('h4', null, gk);
    h.append(el('small', null, [...new Set(l.map((r) => r.region))].join(' · ') + ' · ' + l.length + '건')); c.append(h);
    const tw = el('div', 'tablewrap'), tb2 = el('table'), hr = el('tr');
    ['권역', '공식', '크리에이터', '크리에이터 최다 포맷', '크리에이터 조회수 중간값', '반응도', '대표 크리에이터 영상'].forEach((x, i) => hr.append(el('th', i && i < 3 || i === 4 || i === 5 ? 'num' : null, x)));
    const th2 = el('thead'); th2.append(hr); tb2.append(th2);
    const bd = el('tbody');
    REGIONS.filter((rg) => l.some((r) => r.region === rg)).forEach((rg) => {
      const rs = l.filter((r) => r.region === rg), cr = rs.filter(isCreator);
      const fc = new Map(); cr.forEach((r) => fc.set(r.format, (fc.get(r.format) || 0) + 1));
      const tf = [...fc.entries()].sort((a, b) => b[1] - a[1])[0];
      const best = cr.slice().sort((a, b) => (+b.views || 0) - (+a.views || 0))[0];
      const tr = el('tr'), td = (x, cl) => { const e = el('td', cl); if (x instanceof Node) e.append(x); else e.textContent = x; tr.append(e); };
      td(rg); td(String(rs.length - cr.length), 'num'); td(String(cr.length), 'num');
      td(tf ? (G.fname.get(tf[0]) || tf[0]) + ' ' + tf[1] : '—');
      td(cr.length ? fmtViews(median(cr.map((r) => +r.views || 0))) : '—', 'num');
      td(cr.length ? pct(median(cr.map(engage)), 1) : '—', 'num');
      td(best ? glLink(best, fmtViews(best.views) + ' · ' + best.title) : '—', 'rep');
      bd.append(tr);
    });
    tb2.append(bd); tw.append(tb2); c.append(tw); box.append(c);
  });
  // C. most engaging creator videos per region
  const eb = $('cmpEngage'); eb.textContent = '';
  regs.forEach((rg) => {
    const list = rows.filter((r) => r.region === rg && isCreator(r) && (+r.views || 0) >= 10000).sort((a, b) => engage(b) - engage(a)).slice(0, 4);
    const sec = el('div', 'lanerow'), h = el('h4', null, rg);
    const g = el('div', 'grid');
    if (!list.length) g.append(el('div', 'empty', '조회 1만 이상 크리에이터 콘텐츠가 없어요.'));
    list.forEach((r) => { const cd = glCard(r); const v = cd.querySelector('.views'); if (v) v.append(el('span', 'daily', ' · 반응도 ' + pct(engage(r), 1))); g.append(cd); });
    sec.append(h, g); eb.append(sec);
  });
}
// 권역별 주요 (신규) 소재: per region, the official and creator top 5 by views among uploads within `days` of the update date.
// At most 2 per title in each lane, so one game cannot fill a lane.
const TOP_N = 5, TOP_PER_TITLE = 2;
const TOP_DAYS = { glnew: 7, glhome: 365 };
function pickTop(list) {
  const per = new Map(), out = [];
  for (const r of list.slice().sort((a, b) => (+b.views || 0) - (+a.views || 0))) {
    const k = r.gk || r.game, n = per.get(k) || 0;
    if (n >= TOP_PER_TITLE) continue;
    per.set(k, n + 1); out.push(r);
    if (out.length >= TOP_N) break;
  }
  return out;
}
// { region: { official: [...], creator: [...], n } } for the regions in view
function topByRegion(rows, days) {
  const out = {};
  (st.area ? [st.area] : REGIONS).forEach((rg) => {
    const list = rows.filter((r) => r.region === rg && glAge(r) <= days);
    out[rg] = { n: list.length, official: pickTop(list.filter((r) => !isCreator(r))), creator: pickTop(list.filter(isCreator)) };
  });
  return out;
}
function renderGlTop(rows, view) {
  const isNew = view === 'glnew', days = TOP_DAYS[view];
  const note = $(isNew ? 'glNewNote' : 'glHomeNote'), box = $(isNew ? 'glNewRegions' : 'glRegions');
  note.textContent = G
    ? (isNew ? '업데이트 기준 7일 이내 업로드 영상 중' : '업데이트 기준 1년 이내 업로드 영상 중') + ' 조회수 상위를 권역마다 공식 5 · 크리에이터 5로 보여줘요. 한 게임은 구분마다 최대 2개예요.'
      + (isNew ? ' 올라온 지 오래될수록 조회수가 쌓이므로 일평균 조회수를 함께 적었어요.' : '') + ' 수치는 ' + G.updated.replace(/-/g, '.') + ' 유튜브 공개 수치예요.'
    : '글로벌 콘텐츠를 불러오는 중입니다…';
  box.textContent = '';
  const tops = G ? topByRegion(rows, days) : null;
  const gw = G && G.growth && G.growth.from ? G.growth : null;
  if (isNew) renderWeekly(rows, gw);
  (st.area ? [st.area] : REGIONS).forEach((rg) => {
    const sec = el('section', 'month region');
    const h3 = el('h3', null, rg);
    if (G) h3.append(el('small', null, (isNew ? '7일 이내 ' : '1년 이내 ') + tops[rg].n.toLocaleString() + '건 중'));
    const more = el('button', 'more', rg + ' 콘텐츠 갤러리 →'); more.type = 'button';
    more.onclick = () => { st.area = rg; goGl('glgallery'); };
    h3.append(more); sec.append(h3);
    [['official', '공식 채널'], ['creator', '크리에이터']].forEach(([k, label]) => {
      const lane = el('div', 'lanerow'), h4 = el('h4', null, label + ' Top ' + TOP_N);
      const g = el('div', 'grid');
      if (!G) for (let i = 0; i < TOP_N; i++) g.append(skelCard());
      else if (!tops[rg][k].length) g.append(el('div', 'empty', '조건에 맞는 콘텐츠가 없어요.'));
      else { tops[rg][k].forEach((r) => g.append(glCard(r, isNew))); if (tops[rg][k].length < TOP_N) h4.append(el('small', null, tops[rg][k].length + '건만 해당')); }
      lane.append(h4, g); sec.append(lane);
    });
    // 주간 급상승: views gained between the last two snapshots, any upload date, both lanes, max 2 per title
    if (isNew && G) {
      const lane = el('div', 'lanerow'), h4 = el('h4', null, '주간 급상승 Top ' + TOP_N);
      const g = el('div', 'grid');
      if (!gw) { h4.append(el('small', null, '두 번째 수치 스냅숏(다음 정기 업데이트) 이후 표시돼요')); }
      else {
        h4.append(el('small', null, gw.from.slice(5).replace('-', '/') + ' → ' + gw.to.slice(5).replace('-', '/') + ' 조회수 증가 기준 · 업로드 시점 무관'));
        const up = pickTopBy(rows.filter((r) => r.region === rg && r.gw > 0), 'gw');
        if (!up.length) g.append(el('div', 'empty', '조건에 맞는 콘텐츠가 없어요.'));
        up.forEach((r) => { const cd = glCard(r); const v = cd.querySelector('.views'); if (v) v.append(el('span', 'gain', ' · ' + gw.days + '일간 +' + fmtViews(r.gw))); g.append(cd); });
      }
      lane.append(h4, g); sec.append(lane);
    }
    box.append(sec);
  });
}
const pickTopBy = (list, key) => {
  const per = new Map(), out = [];
  for (const r of list.slice().sort((a, b) => (+b[key] || 0) - (+a[key] || 0))) {
    const k = r.gk || r.game, n = per.get(k) || 0;
    if (n >= TOP_PER_TITLE) continue;
    per.set(k, n + 1); out.push(r);
    if (out.length >= TOP_N) break;
  }
  return out;
};
// 이번 주 요약: one line per region, written from the data (no AI): uploads, the busiest title, the creator format that stood out, the top riser
function renderWeekly(rows, gw) {
  const box = $('glWeekly'); box.textContent = '';
  if (!G) { box.hidden = true; return; }
  box.hidden = false;
  const h = el('h2', null, '이번 주 요약');
  h.append(el('small', null, '업데이트 ' + G.updated.replace(/-/g, '.') + ' · 7일 이내 업로드 기준' + (gw ? ' · 급상승 ' + gw.from.slice(5).replace('-', '/') + '→' + gw.to.slice(5).replace('-', '/') : '')));
  const ul = el('ul');
  (st.area ? [st.area] : REGIONS).forEach((rg) => {
    const all = rows.filter((r) => r.region === rg), wk = all.filter((r) => glAge(r) <= 7);
    const li = el('li'); li.append(el('span', 'rg', rg));
    const p = el('span');
    if (!wk.length) { p.append('이번 주 새 업로드가 없어요.'); li.append(p); ul.append(li); return; }
    const nc = wk.filter(isCreator).length;
    p.append('새 업로드 ', el('b', null, wk.length + '건'), ' (크리에이터 ' + nc + ')');
    const byT = new Map(); wk.forEach((r) => byT.set(r.gk, (byT.get(r.gk) || 0) + 1));
    const tt = [...byT.entries()].sort((a, b) => b[1] - a[1])[0];
    if (tt) p.append(' · 업로드 최다 ', el('b', null, tt[0]), ' ' + tt[1] + '건');
    // the creator format whose share this week is furthest above its share over the year
    const cw = wk.filter(isCreator), cy = all.filter(isCreator);
    if (cw.length >= 5) {
      const share = (l, f) => l.filter((r) => r.format === f).length / l.length;
      const best = [...new Set(cw.map((r) => r.format))].map((f) => [f, share(cw, f), share(cy, f)]).filter((x) => cw.filter((r) => r.format === x[0]).length >= 3)
        .sort((a, b) => (b[1] - b[2]) - (a[1] - a[2]))[0];
      if (best && best[1] - best[2] >= 0.05) p.append(' · 크리에이터 ', el('b', null, G.fname.get(best[0]) || best[0]), ' ' + pct(best[1]) + ' (평소 ' + pct(best[2]) + ')');
    }
    if (gw) {
      const up = all.filter((r) => r.gw > 0).sort((a, b) => b.gw - a.gw)[0];
      if (up) { p.append(' · 급상승 1위 ', el('b', null, up.gk), ' '); p.append(glLink(up, '"' + (up.title || '').slice(0, 28) + '…" +' + fmtViews(up.gw))); }
    }
    li.append(p); ul.append(li);
  });
  box.append(h, ul);
}
// 콘텐츠 갤러리: the lane buttons pick 전체 / 공식 / 크리에이터 and show each one's count under the other conditions
function renderGlGallery(rows) {
  const both = baseGl(false, false, true);
  const nc = both.filter((r) => r.source === '크리에이터').length;
  $('nAll').textContent = G ? both.length.toLocaleString() : '';
  $('nOfficial').textContent = G ? (both.length - nc).toLocaleString() : '';
  $('nCreator').textContent = G ? nc.toLocaleString() : '';
  [['laneAll', 'all'], ['laneOfficial', 'official'], ['laneCreator', 'creator']].forEach(([id, v]) => $(id).setAttribute('aria-pressed', String(st.lane === v)));
  // uploads within 90 days of the update: cards by upload month (newest month first); older ones: one list without months
  const box = $('glMonths'); box.textContent = '';
  $('glOld').hidden = true; $('glMore').hidden = true;
  if (!G) { const g = el('div', 'grid'); for (let i = 0; i < 8; i++) g.append(skelCard()); box.append(g); return; }
  if (!rows.length) { box.append(el('div', 'empty', '조건에 맞는 콘텐츠가 없습니다. 필터를 줄여 보세요.')); return; }
  const recent = [], old = [];
  rows.forEach((r) => (glAge(r) <= CARD_DAYS ? recent : old).push(r));
  const months = new Map();
  glSort(recent).forEach((r) => { const k = String(r.date).slice(0, 7); if (!months.has(k)) months.set(k, []); months.get(k).push(r); });
  [...months.keys()].sort().reverse().forEach((k) => {
    const list = months.get(k), open = st.openMonths['gl:' + k];
    const sec = el('section', 'month');
    const h3 = el('h3', null, k.slice(0, 4) + '년 ' + (+k.slice(5)) + '월 업로드');
    const nc = list.filter(isCreator).length;
    h3.append(el('small', null, list.length.toLocaleString() + '건 · 공식 ' + (list.length - nc).toLocaleString() + ' · 크리에이터 ' + nc.toLocaleString()));
    const g = el('div', 'grid');
    list.slice(0, open ? list.length : 12).forEach((r) => g.append(glCard(r)));
    sec.append(h3, g);
    if (list.length > 12) {
      const b = el('button', 'btn', open ? '접기' : '이 달 콘텐츠 모두 보기 (' + (list.length - 12).toLocaleString() + '건 더)'); b.type = 'button';
      b.onclick = () => { st.openMonths['gl:' + k] = !open; render(); };
      sec.append(b);
    }
    box.append(sec);
  });
  if (!old.length) return;
  $('glOld').hidden = false;
  const h = $('glOldHead'); h.textContent = '게시 ' + CARD_DAYS + '일 지난 콘텐츠';
  h.append(el('small', null, old.length.toLocaleString() + '건 · 썸네일 없이 목록으로 보관 · 고화질 PPT는 PC 스크립트로 만들어요'));
  const tb = $('glOldRows'); tb.textContent = '';
  glSort(old).slice(0, st.shown).forEach((r) => {
    const tr = el('tr'), td = (t, c) => { const x = el('td', c, t); tr.append(x); return x; };
    td(String(r.date || '').replace(/-/g, '.'), 'num'); td(r.region); td(r.game_ko || r.game); td(isCreator(r) ? '크리에이터' : '공식');
    const tt = td('', 'ttl'), a = el('a', null, r.title || '(제목 없음)'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener'; a.title = r.title || ''; tt.append(a);
    td(r.channel || '', 'ch').title = r.channel || '';
    td(fmtViews(r.views), 'num'); td(fmtViews(r.likes), 'num');
    if (r.unavailable) tr.style.opacity = '.55';
    tb.append(tr);
  });
  $('glMore').hidden = old.length <= st.shown;
  $('glMore').textContent = '목록 더 보기 (' + (old.length - st.shown).toLocaleString() + '건 남음)';
}
const CARD_DAYS = 90;
function renderActiveGl(rows) {
  const bar = $('activeBar'); bar.textContent = '';
  const cnt = el('span', 'count');
  const what = st.view === 'glgallery' && st.lane !== 'all' ? (st.lane === 'creator' ? '크리에이터 콘텐츠' : '공식 채널 콘텐츠') : '콘텐츠';
  cnt.append(what + ' ', el('b', null, G ? rows.length.toLocaleString() : '—'), '건');
  bar.append(cnt);
  const pills = [];
  const add = (label, value, drop) => pills.push([label, value, drop]);
  if (st.area) add('권역', st.area, () => { st.area = ''; });
  if (st.region) add('지역', st.region, () => { st.region = ''; });
  if (st.company) add('게임사', st.company, () => { st.company = ''; st.game = ''; });
  if (st.game) add('게임', st.game, () => { st.game = ''; });
  if (st.device) add('플랫폼', st.device === 'Console' ? '콘솔' : st.device, () => { st.device = ''; });
  if (st.genre) add('장르', st.genre, () => { st.genre = ''; });
  st.tags.forEach((t) => add('특징', t, () => { st.tags = st.tags.filter((x) => x !== t); }));
  if (st.format) add('포맷', $('fFormat').selectedOptions[0] ? $('fFormat').selectedOptions[0].text : st.format, () => { st.format = ''; });
  if (st.from || st.to) add('게시일', rangeLabel(), () => { st.from = ''; st.to = ''; });
  if (st.recent) add('게시 시점', $('fRecent').selectedOptions[0].text, () => { st.recent = ''; $('fRecent').value = ''; });
  if (st.sponsor) add('협찬', '표기 콘텐츠만', () => { st.sponsor = false; $('fSponsor').checked = false; });
  if (!st.playable) add('재생 불가', '포함', () => { st.playable = true; $('fPlayable').checked = true; });
  if (pills.length) bar.append(el('span', 'sep'));
  pills.forEach(([label, value, drop]) => {
    const p = el('button', 'pill'); p.type = 'button'; p.title = label + ' 조건 해제';
    p.append(el('small', null, label), value, el('span', 'x', '×'));
    p.onclick = () => { drop(); st.shown = 60; render(); };
    bar.append(p);
  });
  if (pills.length) { const c = el('button', 'clear', '조건 모두 해제'); c.type = 'button'; c.onclick = clearConditions; bar.append(c); }
}

$('tabGlNew').onclick = () => goGl('glnew');
$('tabGlHome').onclick = () => goGl('glhome');
$('tabGlTitles').onclick = () => goGl('gltitles');
$('tabGlCompare').onclick = () => goGl('glcompare');
$('cmpCreator').onclick = () => { st.cmpLane = '크리에이터'; render(); };
$('cmpOfficial').onclick = () => { st.cmpLane = '공식'; render(); };
$('tabGlGallery').onclick = () => goGl('glgallery');
$('laneAll').onclick = () => { st.lane = 'all'; st.shown = 60; render(); };
$('laneOfficial').onclick = () => { st.lane = 'official'; st.shown = 60; render(); };
$('laneCreator').onclick = () => { st.lane = 'creator'; st.shown = 60; render(); };
$('glMore').onclick = () => { st.shown += 60; render(); };
$('fFormat').onchange = (e) => { st.format = e.target.value; st.shown = 60; render(); };
$('fRecent').onchange = (e) => { st.recent = e.target.value; st.shown = 60; render(); };
$('fSponsor').onchange = (e) => { st.sponsor = e.target.checked; st.shown = 60; render(); };
$('fPlayable').onchange = (e) => { st.playable = e.target.checked; st.shown = 60; render(); };
// ---- global content deck: same layout as the ad deck; captions carry region, format and the YouTube numbers ----
// the top tabs export exactly the cards on screen (region by region, official then creator); the gallery exports everything filtered
const exportRowsGl = () => {
  if (!TOP_DAYS[st.view]) return glSort(baseGl(false, false, st.view !== 'glgallery'));
  const t = topByRegion(baseGl(false, false, true), TOP_DAYS[st.view]);
  return Object.values(t).flatMap((x) => x.official.concat(x.creator));
};
const glSortLabel = () => (SORTS[st.view].find(([v]) => v === st.sorts[st.view]) || ['', ''])[1];
function condLabelsGl() {
  const out = [], terms = st.terms.concat(st.text.trim() ? [st.text.trim()] : []);
  if (terms.length) out.push('검색 ' + terms.map((t) => '"' + t + '"').join(' / '));
  if (TOP_DAYS[st.view]) out.push(TITLES[st.view] + ' (공식 5 · 크리에이터 5)');
  out.push(st.area || '전체 권역');
  if (st.view === 'glgallery' && st.lane !== 'all') out.push(st.lane === 'creator' ? '크리에이터' : '공식 채널');
  if (st.region) out.push(st.region + ' 게임사');
  if (st.company) out.push(st.company);
  if (st.game) out.push(st.game);
  if (st.device) out.push(st.device === 'Console' ? '콘솔' : st.device);
  if (st.genre) out.push(st.genre);
  st.tags.forEach((t) => out.push('#' + t));
  if (st.format && G) out.push(G.fname.get(st.format) || st.format);
  if (st.from || st.to) out.push('게시 ' + rangeLabel());
  if (st.recent) out.push($('fRecent').selectedOptions[0].text);
  if (st.sponsor) out.push('협찬 표기');
  if (!st.playable) out.push('재생 불가 포함');
  return out;
}
const GL_GROUPS = { game: '게임별', region: '권역별', 'region-game': '권역 → 게임별' };
const glName = (r) => r.game_ko || r.gk || r.game;
function groupRowsGl(rows, by) {
  const sumV = (l) => fmtViews(l.reduce((a, r) => a + (+r.views || 0), 0));
  const nT = (l) => new Set(l.map(glName)).size;
  if (by === 'game') return bucket(rows, glName).map(([k, l]) => ({ title: k, path: l[0].co + ' · ' + k, desc: l[0].co + ' · ' + l[0].genre + ' · 콘텐츠 ' + l.length + '건 · 합산 조회 ' + sumV(l), rows: l, divider: true }));
  if (by === 'region') return bucket(rows, (r) => r.region).map(([k, l]) => ({ title: k, path: k, desc: '타이틀 ' + nT(l) + '종 · 콘텐츠 ' + l.length + '건 · 합산 조회 ' + sumV(l), rows: l, divider: true }));
  if (by === 'region-game') return bucket(rows, (r) => r.region).flatMap(([rg, l]) => [
    { title: rg, path: rg, desc: '타이틀 ' + nT(l) + '종 · 콘텐츠 ' + l.length + '건 · 합산 조회 ' + sumV(l), rows: [], total: l.length, divider: true },
    ...bucket(l, glName).map(([k, gl]) => ({ title: k, sub: true, path: rg + ' · ' + k, desc: '', rows: gl, divider: false }))]);
  return [{ title: '', path: '', rows, divider: false }];
}
// PowerPoint does not read WebP, so the stored thumbnails are redrawn as JPEG
const jpegCache = new Map();
async function glImage(r) {
  const src = glThumbs[REGION_CODE[r.region]] && glThumbs[REGION_CODE[r.region]][r.yt];
  if (!src) return null;
  if (jpegCache.has(src)) return jpegCache.get(src);
  const i = await loadImg(src); if (!i) return null;
  const cv = document.createElement('canvas'); cv.width = i.naturalWidth; cv.height = i.naturalHeight;
  const cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(i, 0, 0);
  const out = { data: cv.toDataURL('image/jpeg', 0.92), w: cv.width, h: cv.height };
  jpegCache.set(src, out); return out;
}
async function buildDeckGl(rows, per, by, total) {
  const pptx = new window.PptxGenJS(); pptx.layout = 'LAYOUT_WIDE'; pptx.title = '글로벌 게임 콘텐츠 모음';
  const conds = condLabelsGl().join(' · ');
  const cover = pptx.addSlide(); cover.background = { color: P.rail };
  cover.addText('글로벌 게임 콘텐츠 모음', { x: 0.7, y: 2.2, w: 12, h: 0.9, fontFace: FONT, fontSize: 36, bold: true, color: 'FFFFFF' });
  cover.addText(conds, { x: 0.7, y: 3.15, w: 12, h: 0.6, fontFace: FONT, fontSize: 16, color: 'C9C6E8' });
  cover.addText('콘텐츠 ' + rows.length + '건' + (total > rows.length ? ' (전체 ' + total + '건 중)' : '') + ' · ' + glSortLabel() + ' · 수치 기준 ' + G.updated.replace(/-/g, '.') + '\n출처: 유튜브 공개 수치 · 게임 광고 센터 글로벌 아카이브. 장르·포맷·협찬 여부는 분석값입니다.',
    { x: 0.7, y: 4.0, w: 12, h: 0.9, fontFace: FONT, fontSize: 12, color: 'A29FBD', valign: 'top' });
  const [cols, rws] = per === 4 ? [2, 2] : per === 9 ? [3, 3] : [3, 2];
  const X0 = 0.4, Y0 = 0.7, W = 12.53, H = 6.6, GAP = 0.22;
  const cw = (W - GAP * (cols - 1)) / cols, ch = (H - GAP * (rws - 1)) / rws;
  const capH = per === 9 ? 0.78 : 1.05;
  const groups = groupRowsGl(rows, by), single = groups.length === 1 && !groups[0].title;
  if (!single) {
    const toc = pptx.addSlide();
    toc.addText('목차 · ' + (GL_GROUPS[by] || ''), { x: 0.6, y: 0.4, w: 12, h: 0.6, fontFace: FONT, fontSize: 22, bold: true, color: P.ink });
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
        const img = await glImage(r);
        if (img) {
          const k = Math.min((cw - 0.08) / img.w, (ih - 0.08) / img.h), w = img.w * k, h = img.h * k;
          s.addImage({ data: img.data.replace(/^data:/, ''), x: x + (cw - w) / 2, y: y + (ih - h) / 2, w, h });
        } else {
          s.addText('썸네일 없음 · 유튜브에서 확인', { x, y, w: cw, h: ih, fontFace: FONT, fontSize: 10, color: P.muted, align: 'center', valign: 'middle' });
        }
        const fmt = (r.format && G.fname.get(r.format)) || r.source;
        const tagText = r.region + ' · ' + fmt + (r.source === '크리에이터' && r.format ? ' · 크리에이터' : '') + (r.sponsored ? ' · 협찬' : '') + (r.unavailable ? ' · 재생 불가' : '');
        s.addText(tagText, { x: x + 0.06, y: y + 0.06, w: Math.min(cw - 0.12, 0.2 + tagText.length * 0.1), h: 0.24, fontFace: FONT, fontSize: 8, bold: true, color: 'FFFFFF', fill: { color: r.unavailable ? P.muted : P.accent }, margin: 2 });
        const meta = r.co + ' · ' + r.genre + (r.tags && r.tags.length ? ' · ' + r.tags.slice(0, 3).map((t) => '#' + t).join(' ') : '');
        const nums = String(r.date || '').replace(/-/g, '.') + ' · 조회 ' + fmtViews(r.views) + ' · 좋아요 ' + fmtViews(r.likes) + ' · 댓글 ' + fmtViews(r.comments);
        const lines = [
          { text: glName(r), options: { fontSize: per === 9 ? 10 : 11.5, bold: true, color: P.ink, breakLine: true } },
          { text: meta, options: { fontSize: 8, color: P.muted, breakLine: true } },
          { text: nums, options: { fontSize: 8, color: P.muted, breakLine: true } },
        ];
        if (r.title && per !== 9) lines.push({ text: clip(r.title, cols === 2 ? 90 : 56), options: { fontSize: 8, color: P.ink, italic: true, breakLine: true } });
        s.addText(lines, { x, y: y + ih + 0.04, w: cw - 0.9, h: capH - 0.04, fontFace: FONT, valign: 'top', margin: 1, fit: 'shrink' });
        if (r.url) s.addText('유튜브 ↗', { x: x + cw - 0.9, y: y + ih + 0.04, w: 0.9, h: 0.24, fontFace: FONT, fontSize: 7.5, color: P.accent, align: 'right', margin: 1, hyperlink: { url: r.url } });
      }
      $('xStatus').textContent = '슬라이드 만드는 중… ' + (g.title || '') + ' ' + (p + 1) + ' / ' + pages;
    }
  }
  return pptx.write({ outputType: 'blob' });
}
async function runExportGl() {
  const go = $('xGo'), status = $('xStatus');
  const per = +$('xPer').value, max = +$('xMax').value, by = $('xGroup').value;
  const all = exportRowsGl();
  go.disabled = true; go.dataset.busy = '1';
  try {
    status.textContent = '이미지 불러오는 중…';
    // when splitting, take contents in turn from each group so the cap does not swallow one group whole
    const order = by ? interleave(all, by === 'game' ? glName : (r) => r.region) : all;
    const rows = order.slice(0, max);
    await Promise.all([loadPptx(), ...[...new Set(rows.map((r) => REGION_CODE[r.region]))].map(loadGlThumbs)]);
    const blob = await buildDeckGl(rows, per, by, all.length);
    const tag = [...st.terms, st.area, st.company, st.game, st.genre, ...st.tags].filter(Boolean).slice(0, 3).join('_') || '전체';
    const gtag = by ? '_' + GL_GROUPS[by].replace(/ → /, '_') : '';
    const filename = ('글로벌콘텐츠_' + tag + gtag + '_' + rows.length + '건_' + G.updated.replace(/-/g, '')).replace(/[\\/:*?"<>|]/g, '').slice(0, 120) + '.pptx';
    await saveDeck(blob, filename, rows.length + '건' + (all.length > max ? ' · 상위 ' + max + '건까지' : ''));
  } catch (e) {
    console.error(e); status.textContent = (e && e.message) || 'PPT를 만들지 못했습니다.';
  } finally { go.disabled = false; delete go.dataset.busy; }
}
