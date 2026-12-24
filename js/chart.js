// 지점 그래프: 실측 수위(10분) + 1시간 전에 냈던 예측(점) + 앞으로 3시간 예측(점선) + 시간 강우(위에서 내려오는 막대) + 기준수위
(function () {
  const { ts, fmtT, m, pad } = window.SITE;
  const NS = 'http://www.w3.org/2000/svg';
  const LVN = ['관심', '주의', '경계', '심각'], LVK = ['att', 'wrn', 'alm', 'srs'], LVC = ['var(--lv1)', 'var(--lv2)', 'var(--lv3)', 'var(--lv4)'];
  const el = (tag, at = {}, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.appendChild(e); return e; };
  function niceStep(span, n) { const raw = span / n; const p = Math.pow(10, Math.floor(Math.log10(raw))); for (const k of [1, 2, 2.5, 5, 10]) if (k * p >= raw) return k * p; return 10 * p; }

  function draw(host, d, hours = 24) {
    host.innerHTML = '';
    const W = 520, H = 300, ML = 48, MR = 44, MT = 26, MB = 28, PW = W - ML - MR, PH = H - MT - MB;
    const t0 = ts(d.issue).getTime(), xa = t0 - hours * 3600e3, xb = t0 + 1.25 * 3600e3;   // 2026-12-24: 1시간 뒤만 보임
    const obs = d.obs.map(([k, v]) => [ts(k).getTime(), v]).filter(([t]) => t >= xa && t <= xb);
    const trail = d.trail.map(([k, v]) => [ts(k).getTime(), v]).filter(([t, v]) => t >= xa && t <= t0 && v != null);
    const rf = (d.rf || []).map(([k, v]) => [ts(k).getTime(), v]).filter(([t, v]) => t > xa && t <= t0 && v != null);
    const base = d.h;
    const fc = base != null && d.p && d.p.length ? [[t0, base], ...d.p.map((v, i) => [t0 + (i + 1) * 3600e3, v])].filter(([, v]) => v != null) : [];
    const vals = [...obs.map(x => x[1]), ...trail.map(x => x[1]), ...fc.map(x => x[1])];
    if (!vals.length) { host.innerHTML = '<p class="caution">최근 관측 자료가 없어 그래프를 그릴 수 없습니다.</p>'; return; }
    let lo = Math.min(...vals), hi = Math.max(...vals); let span = Math.max(hi - lo, 0.2);
    // 기준수위가 가까우면(지금 범위의 1.5배 안) 그래프 안에 넣는다
    const ths = LVK.map((k, i) => ({ i, v: d.th ? d.th[k] : null })).filter(x => x.v != null);
    for (const t of ths) if (t.v > hi && t.v - hi <= 1.5 * span) hi = t.v;
    span = Math.max(hi - lo, 0.2); lo -= span * .12; hi += span * .18;
    const rfTop = Math.max(0, ...rf.map(x => x[1])), rfMax = [10, 30, 60, 120, 200].find(v => v >= rfTop) || rfTop;   // 2026-12-24: 비 눈금 최댓값을 10·30·60·120mm 단계로
    const PF = PW * .84;   // 지난 시간 84% · 1시간 뒤 16%
    const X = t => t <= t0 ? ML + (t - xa) / (t0 - xa) * PF : ML + PF + (t - t0) / (xb - t0) * (PW - PF), Y = v => MT + (hi - v) / (hi - lo) * PH;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${d.name} 수위 그래프` }, host);
    const defs = el('defs', {}, svg);
    const g1 = el('linearGradient', { id: 'gw', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: '0', 'stop-color': '#00ABE9', 'stop-opacity': '.34' }, g1); el('stop', { offset: '1', 'stop-color': '#00ABE9', 'stop-opacity': '0' }, g1);
    const clip = el('clipPath', { id: 'cp' }, defs); el('rect', { x: ML, y: MT, width: PW, height: PH }, clip);
    // 미래 구간 바탕
    el('rect', { x: X(t0), y: MT, width: X(xb) - X(t0), height: PH, fill: '#EEF5EA' }, svg);
    el('text', { x: X(t0) + (X(xb) - X(t0)) / 2, y: MT + PH - 8, 'text-anchor': 'middle', 'font-size': 11, fill: '#5E8A3A', 'font-weight': 700 }, svg).textContent = d.zone || 'AI 예측';
    // 격자·축
    const st = niceStep(hi - lo, 4);
    for (let v = Math.ceil(lo / st) * st; v <= hi; v += st) {
      el('line', { x1: ML, x2: ML + PW, y1: Y(v), y2: Y(v), stroke: '#E8E6E0' }, svg);
      el('text', { x: ML - 8, y: Y(v) + 4, 'text-anchor': 'end', 'font-size': 11, fill: '#66768A', class: 'num' }, svg).textContent = v.toFixed(st < 0.1 ? 2 : 1);
    }
    el('text', { x: ML - 8, y: MT - 6, 'text-anchor': 'end', 'font-size': 10.5, fill: '#66768A' }, svg).textContent = 'm';
    const xs = hours <= 12 ? 3 : hours <= 24 ? 6 : 12;
    for (let k = 1; k <= 1; k++) el('text', { x: X(t0 + k * 3600e3), y: H - 10, 'text-anchor': 'middle', 'font-size': 11, fill: '#5E8A3A', 'font-weight': 700, class: 'num' }, svg).textContent = `+${k}시간`;
    for (let t = Math.ceil(xa / (xs * 3600e3)) * xs * 3600e3; t <= t0 - 1.5 * 3600e3; t += xs * 3600e3) {
      const dd = new Date(t), mid = dd.getUTCHours() === 0;
      el('line', { x1: X(t), x2: X(t), y1: MT, y2: MT + PH, stroke: mid ? '#D6D3CA' : '#EFEDE7' }, svg);
      el('text', { x: X(t), y: H - 10, 'text-anchor': 'middle', 'font-size': 11, fill: mid ? '#3A4757' : '#66768A', 'font-weight': mid ? 700 : 400, class: 'num' }, svg).textContent = mid ? `${dd.getUTCMonth() + 1}. ${dd.getUTCDate()}.` : `${pad(dd.getUTCHours())}시`;
    }
    // 강우 막대 (위에서 아래로)
    const RH = PH * .26;
    for (const [t, v] of rf) if (v > 0) {
      const x1 = X(t - 3600e3), x2 = X(t); const h = v / rfMax * RH;
      el('rect', { x: x1 + .8, y: MT, width: Math.max(x2 - x1 - 1.6, 1), height: h, fill: '#7FD3F2', rx: 1.5 }, svg);
    }
    if (rf.length) {
      el('text', { x: ML + PW + 8, y: MT + 11, 'font-size': 10.5, fill: '#3E9CC4', class: 'num' }, svg).textContent = '0';
      el('text', { x: ML + PW + 8, y: MT + RH + 4, 'font-size': 10.5, fill: '#3E9CC4', class: 'num' }, svg).textContent = `${Math.round(rfMax)}`;
      el('text', { x: ML + PW + 8, y: MT - 6, 'font-size': 10.5, fill: '#3E9CC4' }, svg).textContent = '비 mm';
    }
    // 기준수위
    for (const t of ths) {
      if (t.v >= lo && t.v <= hi) {
        el('line', { x1: ML, x2: ML + PW, y1: Y(t.v), y2: Y(t.v), stroke: LVC[t.i], 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }, svg);
        const lb = el('g', {}, svg);
        el('rect', { x: ML + 6, y: Y(t.v) - 17, width: 78, height: 15, rx: 7.5, fill: LVC[t.i] }, lb);
        el('text', { x: ML + 45, y: Y(t.v) - 6.5, 'text-anchor': 'middle', 'font-size': 10.5, fill: '#fff', 'font-weight': 700 }, lb).textContent = `${LVN[t.i]} ${t.v.toFixed(2)}m`;
      }
    }
    const above = ths.find(t => t.v > hi);
    if (above && base != null) {
      const g = el('g', {}, svg);
      el('rect', { x: ML + 4, y: MT + 4, width: 192, height: 20, rx: 10, fill: '#fff', stroke: '#E8E6E0' }, g);
      el('text', { x: ML + 100, y: MT + 18, 'text-anchor': 'middle', 'font-size': 11, fill: '#3A4757' }, g).textContent = `↑ ${LVN[above.i]} 수위 ${above.v.toFixed(2)}m · 지금보다 ${(above.v - base).toFixed(2)}m 위`;
    }
    const plot = el('g', { 'clip-path': 'url(#cp)' }, svg);
    // 실측: 10분 간격이 끊기면(70분 넘게 빔) 선을 나눈다
    const segs = []; let cur = [];
    for (const p of obs) { if (cur.length && p[0] - cur.at(-1)[0] > 70 * 60e3) { segs.push(cur); cur = []; } cur.push(p); }
    if (cur.length) segs.push(cur);
    for (const s of segs) {
      const dL = s.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join('');
      el('path', { d: `${dL}L${X(s.at(-1)[0]).toFixed(1)},${MT + PH}L${X(s[0][0]).toFixed(1)},${MT + PH}Z`, fill: 'url(#gw)', class: 'fadein', style: '--d:.5s' }, plot);
      const line = el('path', { d: dL, fill: 'none', stroke: '#13263B', 'stroke-width': 2.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, plot);
      const len = line.getTotalLength ? Math.ceil(line.getTotalLength()) : 2000; line.style.setProperty('--len', len); line.classList.add('draw');
    }
    // 1시간 전에 냈던 예측
    for (const [t, v] of trail) el('circle', { cx: X(t), cy: Y(v), r: 3.2, fill: '#fff', stroke: '#6BB43F', 'stroke-width': 1.8, class: 'fadein', style: '--d:1s' }, plot);
    // 지금 선
    el('line', { x1: X(t0), x2: X(t0), y1: MT, y2: MT + PH, stroke: '#13263B', 'stroke-width': 1.2 }, svg);
    const nb = el('g', {}, svg);
    el('rect', { x: X(t0) - 31, y: MT - 17, width: 62, height: 16, rx: 8, fill: '#13263B' }, nb);
    el('text', { x: X(t0), y: MT - 5.5, 'text-anchor': 'middle', 'font-size': 10.5, fill: '#fff', 'font-weight': 700, class: 'num' }, nb).textContent = `${fmtT(new Date(t0), false)} 기준`;
    // 앞으로 3시간
    if (fc.length > 1) {
      el('path', { d: fc.map(([t, v], i) => `${i ? 'L' : 'M'}${X(t).toFixed(1)},${Y(v).toFixed(1)}`).join(''), fill: 'none', stroke: '#5E9E2F', 'stroke-width': 2.4, 'stroke-dasharray': '6 5', class: 'fadein', style: '--d:1.05s' }, plot);
      fc.slice(1).forEach(([t, v], i) => {
        const g = el('g', { class: 'fadein', style: `--d:${1.15 + i * .12}s` }, svg);
        el('circle', { cx: X(t), cy: Y(v), r: 5, fill: '#8DC21F', stroke: '#fff', 'stroke-width': 2 }, g);
        el('text', { x: X(t), y: Y(v) - 10, 'text-anchor': 'middle', 'font-size': 11, fill: '#3F6B1E', 'font-weight': 700, class: 'num' }, g).textContent = v.toFixed(2);
      });
    }
    // 마우스 따라 값 보기
    const tip = document.createElement('div'); tip.className = 'tip'; host.appendChild(tip);
    const cross = el('line', { y1: MT, y2: MT + PH, stroke: '#1F7FC0', 'stroke-width': 1, opacity: 0 }, svg);
    const hit = el('rect', { x: ML, y: MT, width: PW, height: PH, fill: 'transparent' }, svg);
    const near = (arr, t, tol) => { let b = null, bd = tol; for (const p of arr) { const dd = Math.abs(p[0] - t); if (dd <= bd) { bd = dd; b = p; } } return b; };
    function move(ev) {
      const r = svg.getBoundingClientRect(); const px = (ev.touches ? ev.touches[0].clientX : ev.clientX) - r.left; const sx = px / r.width * W;
      const t = sx <= ML + PF ? xa + (sx - ML) / PF * (t0 - xa) : t0 + (sx - ML - PF) / (PW - PF) * (xb - t0); if (t < xa || t > xb) return out();
      const o = near(obs, t, 35 * 60e3), p1 = near(trail, t, 31 * 60e3), f = t > t0 ? near(fc.slice(1), t, 31 * 60e3) : null, rr = near(rf.map(([a, b]) => [a - 1800e3, b]), t, 31 * 60e3);
      const tt = (o || p1 || f || [t])[0]; cross.setAttribute('x1', X(tt)); cross.setAttribute('x2', X(tt)); cross.setAttribute('opacity', .6);
      tip.innerHTML = `<b>${fmtT(new Date(tt))}</b>` + (o ? `<br>실측 <b>${m(o[1])} m</b>` : '') + (p1 ? `<br>1시간 전 예측 <b>${m(p1[1])} m</b>` : '') + (f ? `<br>AI 예측 <b>${m(f[1])} m</b>` : '') + (rr ? `<br>비 <b>${rr[1].toFixed(1)} mm</b>/시간` : '');
      tip.style.opacity = 1; const L = X(tt) / W * r.width; tip.style.left = `${Math.min(Math.max(L + 12, 0), r.width - tip.offsetWidth - 4)}px`; tip.style.top = '8px';
    }
    function out() { tip.style.opacity = 0; cross.setAttribute('opacity', 0); }
    hit.addEventListener('mousemove', move); hit.addEventListener('mouseleave', out); hit.addEventListener('touchmove', move, { passive: true }); hit.addEventListener('touchend', out);
  }
  window.SITE.drawChart = draw;
})();
