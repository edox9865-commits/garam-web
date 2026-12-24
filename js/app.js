// 실시간 예측 화면 (지도 + 목록 + 지점 상세)
(async function () {
  const { getJSON, setIssue, m, cm, esc, ts, fmtT, fmtDay, LV, KEYS, drawChart } = window.SITE;
  const $ = id => document.getElementById(id);
  const LVC = ['#1F7FC0', '#E3B21C', '#F08A24', '#E0452B', '#8E1B3A'];
  let D, sel = null, filter = 'all', shown = 30, hours = 12;
  const markers = new Map(), arrows = new Map();
  const isHold = s => s.status === 'hold';
  const usable = s => s.ok && !isHold(s);
  const rise1 = s => usable(s) && s.h != null && s.p[0] != null ? s.p[0] - s.h : null;
  // 오름 표시(2026-12-24): 1시간 뒤 5cm 이상이면서, 최근 3시간에 비가 왔거나 지난 1시간에 실제로 2cm 이상 올랐을 때만. 비도 없고 수위도 그대로면 표시하지 않는다.
  const isUp = s => (rise1(s) ?? 0) >= 0.05 && ((s.r3 || 0) > 0 || (s.dh1 || 0) >= 0.02);
  const lvKey = s => isHold(s) ? 'lvhold' : usable(s) ? `lv${s.lvPred}` : 'lvna';
  const HOLDWHY = { datum: '올해 이 지점의 수위 값이 작년까지와 수 m 차이 납니다. 재는 기준점이 바뀐 것으로 보여 확인하고 있습니다.', mismatch: '같은 시각에 받은 두 관측 자료의 수위가 1~2m 다릅니다. 어느 값이 맞는지 확인하고 있습니다.' };

  // ── 지도 ──
  const map = L.map('map', { zoomControl: false, minZoom: 6, maxZoom: 15, attributionControl: true });
  const KB = [[33.6, 125.6], [38.45, 129.6]], fitKorea = () => { const sw = document.querySelector('.side')?.offsetWidth || 0, mw = map.getSize().x, off = innerWidth > 900 ? Math.max(0, Math.min(sw, mw - 560)) : 0; map.fitBounds(KB, { paddingTopLeft: [10, 10], paddingBottomRight: [off + 10, 10] }); };   // 넓은 화면은 창 가운데, 좁으면 지도 칸 가운데
  fitKorea();
  L.control.zoom({ position: 'topleft' }).addTo(map);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
  map.setMaxBounds([[32.4, 123.6], [39.2, 132.4]]);
  // 대한민국만 보이게: 바다·이웃 나라·군사분계선 북쪽을 바다색으로 덮는다 (analysis/make_site_basemap.py)
  map.createPane('mask').style.zIndex = 350; map.getPane('mask').style.pointerEvents = 'none';
  fetch('data/korea_mask.json?v=1').then(r => r.json()).then(K => {
    const SEA = '#DCE6EE', world = [[-85, -179], [85, -179], [85, 179], [-85, 179]];
    L.polygon([world, ...K.land, ...K.isles], { pane: 'mask', interactive: false, fillColor: SEA, fillOpacity: 1, color: '#A9BCCB', weight: .9, smoothFactor: .5 }).addTo(map);
    L.polygon(K.north, { pane: 'mask', interactive: false, stroke: false, fillColor: SEA, fillOpacity: 1 }).addTo(map);
  }).catch(() => {});

  async function load() {
    try { D = await getJSON('data/now.json'); }
    catch (e) { $('keybox').textContent = '예측 자료를 불러오지 못했습니다. 잠시 뒤 다시 열어 주십시오.'; return false; }
    setIssue(D.issue, D.made); return true;
  }

  function summary() {
    const c = D.counts, ok = D.stations.filter(usable), lv = ok.filter(s => s.lvPred > 0), up = ok.filter(isUp);
    $('nAll').textContent = c.n; $('tOk').innerHTML = `${ok.length}<small>/ ${c.n}</small>`;
    $('tUp').innerHTML = `${up.length}<small>곳</small>`; $('tRain').innerHTML = `${D.stations.filter(s => s.r3 >= 1).length}<small>곳</small>`;
    $('tLv').innerHTML = `${lv.length}<small>곳</small>`; $('tLvBox').classList.toggle('hot', lv.length > 0);
    const kb = $('keybox'); kb.classList.toggle('warn', lv.length > 0);
    if (lv.length) {
      const top = Math.max(...lv.map(s => s.lvPred));
      kb.innerHTML = `<b>${lv.length}곳</b>이 1시간 안에 <b>${LV[1]} 수위 이상</b>으로 예상됩니다. 가장 높은 단계는 <b>${LV[top]} 수위</b>입니다. 지점을 눌러 그래프를 확인하십시오.`;
    } else if (up.length) {
      kb.innerHTML = `1시간 안에 기준수위를 넘을 것으로 예상되는 지점은 <b>없습니다.</b> 1시간 안에 5cm 이상 오를 것으로 보이는 지점은 <b>${up.length}곳</b>입니다.`;
    } else kb.innerHTML = `1시간 안에 기준수위를 넘을 것으로 예상되는 지점은 <b>없습니다.</b> 전국 하천이 대체로 평소 수위를 보이고 있습니다.`;
  }

  const FILTERS = [['all', '전체', () => true], ['lv', '기준 이상 예상', s => usable(s) && s.lvPred > 0], ['up', '오름 예상', isUp],
    ['rain', '비 온 곳', s => s.r3 >= 1], ['hold', '자료 점검 중', s => isHold(s)], ['off', '예측 쉬는 중', s => !usable(s) && !isHold(s)]];
  function filters() {
    $('filters').innerHTML = FILTERS.map(([k, t, f]) => `<button data-k="${k}" class="${k === filter ? 'on' : ''}">${t}<span>${D.stations.filter(f).length}</span></button>`).join('');
  }
  $('filters').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; filter = b.dataset.k; shown = 30; filters(); list(); });
  $('q').addEventListener('input', () => { shown = 30; list(); });

  function score(s) { return (usable(s) ? 0 : -1e6) + s.lvPred * 1e4 + (rise1(s) ?? -1) * 100 + (s.r3 || 0); }
  function list() {
    const q = $('q').value.trim(), f = FILTERS.find(x => x[0] === filter)[2];
    const L_ = D.stations.filter(f).filter(s => !q || (s.name + ' ' + s.addr).includes(q)).sort((a, b) => score(b) - score(a));
    const html = L_.slice(0, shown).map(s => {
      const r = rise1(s); const d = r == null ? (isHold(s) ? '자료 점검 중' : '예측 쉬는 중') : `1시간 뒤 ${cm(r)}cm`;
      return `<button class="row ${lvKey(s)}${sel === s.code ? ' sel' : ''}" data-c="${s.code}">
        <span class="bar"></span>
        <span><span class="nm">${esc(s.name)}</span><br><span class="ad">${esc(s.addr)}</span></span>
        <span class="vals"><span class="h">${isHold(s) ? '—' : m(s.h) + ' m'}</span><br><span class="d ${isHold(s) ? 'held' : r >= 0.01 ? 'up' : r <= -0.01 ? 'down' : ''}">${d}</span></span></button>`;
    }).join('');
    $('list').innerHTML = (html || '<p class="empty">조건에 맞는 지점이 없습니다.</p>') + (L_.length > shown ? `<button class="more" id="more">${L_.length - shown}곳 더 보기</button>` : '') +
      `<p class="caution" style="margin-top:10px">AI 모델 학습·검증용 시험 운영 결과입니다. 공식 홍수 정보가 아닙니다. 홍수 정보와 대피 판단은 <a href="https://www.hrfco.go.kr" target="_blank" rel="noopener">홍수통제소</a>와 지자체의 공식 발표를 따르십시오.</p>`;
    const mo = $('more'); if (mo) mo.onclick = () => { shown += 60; list(); };
  }
  $('list').addEventListener('click', e => { const b = e.target.closest('.row'); if (b) open(b.dataset.c, true); });

  map.on('zoomend', () => { if (D) paint(); });
  function paint() {
    for (const s of D.stations) {
      if (s.lat == null) continue;
      const u = usable(s), hd = isHold(s), c = hd ? '#5B6573' : u ? LVC[s.lvPred] : '#fff', up = isUp(s), on = sel === s.code;
      const z = map.getZoom(), R = z <= 7 ? 3.6 : z <= 8 ? 4.4 : z <= 10 ? 5.2 : 6;   // 2026-12-24: 점 크기 줄이고 확대할수록 조금 키움
      const st = { radius: on ? R + 3 : (u && s.lvPred ? R + 1.5 : R), fillColor: c, fillOpacity: u || hd ? .95 : 1, color: hd ? '#fff' : (u ? '#fff' : '#A9B3BE'), weight: on ? 2.4 : (z <= 7 ? 1 : 1.3), dashArray: hd ? '3 2' : null };
      let mk = markers.get(s.code);
      if (!mk) {
        mk = L.circleMarker([s.lat, s.lon], st).addTo(map);
        mk.bindTooltip('', { direction: 'top', offset: [0, -6] }); mk.on('click', () => open(s.code, false)); markers.set(s.code, mk);
      } else mk.setStyle(st);
      mk.setTooltipContent(`<b>${esc(s.name)}</b><br>` + (hd ? '<span style="color:#B23A17;font-weight:700">자료 점검 중</span>' : `지금 ${m(s.h)} m` + (u && s.p[0] != null ? ` · 1시간 뒤 ${m(s.p[0])} m` : '')));
      // 오름 표시: 점 바깥에 흰 틈을 두고 남색 고리 (점 색과 무관하게 보이게, 2026-12-24)
      let ar = arrows.get(s.code);
      if (up) {
        const hs = { radius: st.radius + 3.2, fill: false, color: '#13263B', weight: 2.2, opacity: 1, interactive: false, className: 'uphalo' };
        if (!ar) { ar = L.circleMarker([s.lat, s.lon], hs).addTo(map); arrows.set(s.code, ar); } else ar.setStyle(hs);
      } else if (ar) { ar.remove(); arrows.delete(s.code); }
      if (u && s.lvPred) mk.bringToFront();
    }
    const sm = sel && markers.get(sel); if (sm) sm.bringToFront();
  }

  // ── 지점 상세 ──
  async function open(code, fly) {
    sel = code; paint(); list(); try { history.replaceState(null, '', `#st-${code}`); } catch (e) {}   // 주소 바꾸기가 막힌 곳(퍼가기·미리보기)에서도 창은 열리게
    const s = D.stations.find(x => x.code === code); if (!s) return;
    if (fly && s.lat != null) map.flyTo([s.lat, s.lon], Math.max(map.getZoom(), 10), { duration: .6 });
    $('dName').textContent = s.name; $('dAddr').textContent = s.addr; $('dH').innerHTML = `${m(s.h)}<small>m</small>`;
    $('drawer').classList.toggle('held', isHold(s));
    $('dBan').hidden = !isHold(s);
    $('dMeta').innerHTML = isHold(s) ? `확인 전 관측값입니다<br>판단에 쓰지 마십시오` : `지난 1시간 <b>${s.dh1 == null ? '—' : cm(s.dh1) + 'cm'}</b><br>${fmtDay(ts(D.issue))} ${fmtT(ts(D.issue), false)} 관측 기준`;
    $('dBody').innerHTML = '<p class="caution">불러오는 중…</p>';
    $('drawer').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false');
    let d; try { d = await getJSON(`data/st/${code}.json`); } catch { $('dBody').innerHTML = '<p class="caution">이 지점의 자료를 불러오지 못했습니다.</p>'; return; }
    if (sel !== code) return;
    const u = usable(s), rs = d.rain || {}, dry = !(rs.r3 > 0) && !(rs.r24 > 0);
    const preds = u ? `<div class="preds one">${d.p.map((v, i) => { const k = window.SITE.levelOf(v, d.th); const dd = v - d.h; return `<div class="pred lv${k}"><div class="k">1시간 뒤 AI 예측<span class="mode${dry ? '' : ' rain'}">${dry ? '평상시 예측 · 최근 24시간 비 없음' : '비 온 뒤 예측'}</span></div><div class="v num">${m(v)}<small>m</small></div><div class="d num ${dd >= .01 ? 'up' : ''}">지금보다 ${cm(dd)}cm${k ? ` · ${LV[k]} 수위 이상` : ''}</div></div>`; }).join('')}</div>`
      : `<div class="keybox${isHold(s) ? ' stop' : ''}">${isHold(s) ? `<b>이 지점의 수위와 그래프는 확인 전 자료입니다. 홍수 판단에는 홍수통제소 자료를 확인하십시오.</b><br>${HOLDWHY[s.hold] || HOLDWHY.datum} 확인이 끝날 때까지 AI 예측을 내지 않습니다. 이 지점은 홍수통제소 누리집에서 확인하십시오.` : `지금은 이 지점의 <b>예측을 쉬고 있습니다.</b> ${esc(String(s.status).startsWith('rest:') ? '바닷물 높이(조위)나 보 운영에 따라 수위가 움직이는 지점입니다. 조위 자료를 계산에 넣을 때까지 AI 예측을 내지 않습니다.' : s.status === '현재 수위 없음' ? '현재 수위 자료가 들어오지 않았습니다.' : '주변 우량계 자료가 부족합니다.')}`}</div>`;
    const thr = `<div class="thr">${KEYS.map((k, i) => { const v = d.th ? d.th[k] : null; const gap = v != null && d.h != null && !isHold(s) ? v - d.h : null; return `<div class="lv${i + 1}${v == null ? ' none' : ''}"><div class="n">${LV[i + 1]} 수위</div><div class="v num">${v == null ? '—' : v.toFixed(2) + ' m'}</div><div class="g">${isHold(s) && v != null ? '확인 전이라 비교하지 않음' : gap == null ? '정해지지 않음' : gap > 0 ? `지금보다 ${gap.toFixed(2)} m 위` : '지금 넘어 있음'}</div></div>`; }).join('')}</div>`;
    const src = { KMA: '기상청', MOE: '환경부', WAMIS: 'WAMIS' }[rs.src] || '환경부';
    $('dBody').innerHTML = `${preds}
      <section class="card${isHold(s) ? ' dim' : ''}"${isHold(s) ? ' data-stamp="확인 전 자료"' : ''}><h3>수위와 비 <span class="seg" id="seg">${[12, 24, 48].map(h => `<button data-h="${h}" class="${hours === h ? 'on' : ''}">${h}시간</button>`).join('')}</span></h3>
        <div class="chart" id="chart"></div>
        <div class="chart-legend"><span><i></i>실측 수위</span><span><i class="p1"></i>1시간 전에 낸 예측</span>${u ? '<span><i class="fc"></i>1시간 뒤 AI 예측</span>' : ''}<span><i class="rf"></i>시간 강우</span></div></section>
      <section class="card"><h3>기준수위 <span class="tag">홍수통제소 지정</span></h3>${thr}</section>
      <section class="card"><h3>이 지점 정보</h3><dl class="facts">
        <dt>위치</dt><dd>${esc(d.addr || '—')}</dd>
        <dt>강우 자료</dt><dd>${rs.name ? `${esc(rs.name)} 우량계 (${src}${rs.km != null ? (rs.km < 0.1 ? ' · 같은 위치' : ` · ${rs.km}km`) : ''})` : '가까운 우량계 없음'}</dd>
        <dt>최근 비</dt><dd class="num">3시간 ${rs.r3 ?? 0} mm · 24시간 ${rs.r24 ?? 0} mm</dd>
        <dt>예측 기준</dt><dd class="num">${fmtDay(ts(d.issue))} ${fmtT(ts(d.issue), false)}</dd>
        <dt>관측소 코드</dt><dd class="num">${d.code}</dd></dl></section>
      ${u ? '<p class="caution">초록 점선은 지금까지의 관측 자료로 계산한 예측입니다. 앞으로 올 비는 계산에 넣지 않습니다. 비가 갑자기 세지면 실제 수위가 예측보다 빨리 오를 수 있습니다.</p>' : ''}`;
    const draw = () => drawChart($('chart'), { ...d, p: u ? d.p : [], zone: u && dry ? '평상시 예측' : 'AI 예측' }, hours);
    draw();
    $('seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; hours = +b.dataset.h; $('seg').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  }
  function close() { sel = null; $('drawer').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true'); history.replaceState(null, '', location.pathname + location.search); paint(); list(); }
  $('close').onclick = close;
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && sel) close(); });

  if (!(await load())) return;
  summary(); filters(); list(); paint();
  const h = (location.hash.match(/st[=-](\d+)/) || [])[1] || SITE.Q.get('st'); if (h) open(h, true);
  // 5분마다 새 예측이 나왔는지 본다
  setInterval(async () => { const old = D.issue; if (await load()) { setIssue(D.issue, D.made); if (D.issue !== old) { summary(); filters(); list(); paint(); if (sel) open(sel, false); } } }, 300e3);
})();
