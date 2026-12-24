// 공통: 머리띠·꼬리말·자료 읽기·표기 (2026-12-21)
(function () {
  const Q = new URLSearchParams(location.search);
  if (Q.get('embed') === '1') document.body.classList.add('embed');
  const PAGES = [['index.html', 'AI 수위 예측'], ['record.html', '모델·시험 성적'], ['about.html', '예측 방법·이용 안내']];
  const here = (location.pathname.split('/').pop() || 'index.html');
  const hdr = document.querySelector('header.hdr');
  if (hdr) hdr.innerHTML = `
    <a class="brand" href="index.html" aria-label="가람 GARAM 처음 화면">
      <span class="wm">가람 GARAM</span><span class="full">(<b>G</b>auge-based <b>A</b>I <b>R</b>iver-stage <b>A</b>ssessment <b>M</b>odel)</span></a>
    <nav id="nav">${PAGES.map(([h, t]) => `<a href="${h}"${h === here ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    <div class="issue" id="issue"><span class="pulse"></span><span class="lbl">예측 기준</span><b>—</b></div>
    <button class="menu-btn" aria-label="메뉴 열기" onclick="document.getElementById('nav').classList.toggle('open')">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button>`;
  const ftr = document.querySelector('footer.ftr');
  if (ftr) ftr.innerHTML = `<div class="page">
      <div class="fname"><b>가람 GARAM</b><span><b>G</b>auge-based <b>A</b>I <b>R</b>iver-stage <b>A</b>ssessment <b>M</b>odel</span></div>
      <div class="disc">
        <p><b>이 사이트는 AI 수위예측 모델의 학습과 성능 검증을 위해 시험 운영하는 사이트입니다.</b></p>
        <p>표시된 수위 예측은 AI 모델이 계산한 시험 결과입니다. 국가기관이 관계 법령에 따라 발표하는 홍수·기상 정보가 아니며 이를 대신하지 않습니다.</p>
        <p>홍수 정보와 대피 판단은 <a href="https://www.hrfco.go.kr" target="_blank" rel="noopener">홍수통제소</a>와 <a href="https://www.weather.go.kr" target="_blank" rel="noopener">기상청</a> 그리고 지자체의 공식 발표를 따르십시오. 자세한 내용은 <a href="about.html#terms">이용 조건</a>을 확인하십시오.</p>
        <p>관측 자료: 환경부 홍수통제소 수문자료 · 기상청 방재기상관측(AWS) · 국가수자원관리종합정보시스템(WAMIS) · 지도 © OpenStreetMap 기여자</p>
      </div></div>`;

  const LV = ['정상', '관심', '주의', '경계', '심각'];
  const KEYS = ['att', 'wrn', 'alm', 'srs'];
  const ver = () => Math.floor(Date.now() / 300e3);   // 5분 단위 캐시 무효화
  async function getJSON(u) { const r = await fetch(`${u}?v=${ver()}`, { cache: 'no-store' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
  const ts = s => { s = String(s).replace(/[-: ]/g, ''); return new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8), +s.slice(8, 10), +(s.slice(10, 12) || 0))); };
  const pad = n => String(n).padStart(2, '0');
  const fmtT = (d, withDate = true) => (withDate ? `${d.getUTCMonth() + 1}. ${d.getUTCDate()}. ` : '') + `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  const fmtDay = d => `${d.getUTCFullYear()}. ${d.getUTCMonth() + 1}. ${d.getUTCDate()}.`;
  const m = (v, n = 2) => v == null || !isFinite(v) ? '—' : v.toFixed(n);
  const sgn = (v, n = 2) => v == null || !isFinite(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '±') + Math.abs(v).toFixed(n);
  const cm = v => v == null || !isFinite(v) ? '—' : `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.round(Math.abs(v) * 100)}`;
  const levelOf = (h, th) => { if (h == null || !th) return 0; let k = 0; KEYS.forEach((n, i) => { if (th[n] != null && h >= th[n]) k = i + 1; }); return k; };
  function setIssue(issue, made) {
    const el = document.getElementById('issue'); if (!el || !issue) return;
    const d = ts(issue); const age = (Date.now() + 9 * 3600e3 - d.getTime()) / 3600e3;
    el.querySelector('b').textContent = `${fmtDay(d)} ${fmtT(d, false)}`;
    el.querySelector('.pulse').classList.toggle('stale', age > 2.5);
    el.title = age > 2.5 ? '예측이 2시간 넘게 갱신되지 않았습니다' : `매시간 갱신 · 계산 ${made || ''}`;
  }
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  window.SITE = { Q, LV, KEYS, getJSON, ts, fmtT, fmtDay, m, sgn, cm, levelOf, setIssue, esc, pad };
})();
