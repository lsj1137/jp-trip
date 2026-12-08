// 환율 계산기: 엔·원 어느 칸에 적어도 다른 칸이 바로 바뀐다.
// 환율은 서버(api/rate)가 Yahoo 시세를 5분마다 받아 둔 값. 열어 둔 동안 5분마다 다시 받는다.
// 다른 앱(술·쇼핑·경비·패스)과 같은 도메인이라 받은 환율(krwPerJpy)을 같이 쓴다.
const $ = (s) => document.querySelector(s);
const QUICK = [100, 500, 1000, 3000, 5000, 10000];
const TABLE = [100, 500, 1000, 2000, 3000, 5000, 10000, 20000, 30000, 50000, 100000];

const state = {
  rate: Number(localStorage.getItem('krwPerJpy')) || 8.6,
  updated: localStorage.getItem('krwPerJpyUpdated') || '',
  live: false,
  last: 'yen', // 마지막으로 적은 칸 (환율이 바뀌면 그 칸 기준으로 다시 계산)
};

const num = (s) => Number(String(s).replace(/[^\d.]/g, '')) || 0;
const fmt = (n, digits = 0) => (n ? n.toLocaleString('ko-KR', { maximumFractionDigits: digits }) : '');

function fromYen() {
  const y = num($('#yen').value);
  $('#won').value = fmt(Math.round(y * state.rate));
}
function fromWon() {
  const w = num($('#won').value);
  $('#yen').value = fmt(Math.round(w / state.rate));
}
// 적는 동안에도 천 단위 쉼표를 넣는다 (커서는 끝으로)
function tidy(input) {
  const n = num(input.value);
  input.value = input.value.trim() === "" ? "" : fmt(n);
}

function renderRate() {
  const t = state.updated ? new Date(state.updated) : null;
  const when = t && !isNaN(t) ? `${t.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })} ${t.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })} 기준` : '';
  $('#rateText').textContent = `¥100 = ${(state.rate * 100).toFixed(1)}원${when ? ` · ${when}` : ''}${state.live ? '' : ' (저장된 환율)'}`;
  $('#list').innerHTML = TABLE.map((y) => `<li><span>¥${y.toLocaleString('ja-JP')}</span><b>${fmt(Math.round(y * state.rate))}원</b></li>`).join('');
}

async function loadRate() {
  $('#refresh').disabled = true;
  try {
    const d = await (await fetch('../liquor/api/rate', { cache: 'no-store' })).json();
    if (d.live || !localStorage.getItem('krwPerJpy')) {
      state.rate = d.krwPerJpy;
      state.updated = d.updated ?? '';
      state.live = d.live;
      if (d.live) {
        localStorage.setItem('krwPerJpy', d.krwPerJpy);
        localStorage.setItem('krwPerJpyUpdated', state.updated);
      }
    }
  } catch {
    state.live = false; // 오프라인: 저장된 환율
  }
  $('#refresh').disabled = false;
  renderRate();
  state.last === 'yen' ? fromYen() : fromWon();
}

$('#yen').addEventListener('input', () => {
  state.last = 'yen';
  tidy($('#yen'));
  fromYen();
});
$('#won').addEventListener('input', () => {
  state.last = 'won';
  tidy($('#won'));
  fromWon();
});
for (const id of ['#yen', '#won']) {
  $(id).addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
}
$('#quick').innerHTML = QUICK.map((y) => `<button type="button" data-y="${y}">¥${y.toLocaleString('ja-JP')}</button>`).join('');
$('#quick').addEventListener('click', (e) => {
  const b = e.target.closest('[data-y]');
  if (!b) return;
  state.last = 'yen';
  $('#yen').value = fmt(Number(b.dataset.y));
  fromYen();
});
$('#list').addEventListener('click', (e) => {
  const li = e.target.closest('li');
  if (!li) return;
  state.last = 'yen';
  $('#yen').value = fmt(num(li.querySelector('span').textContent));
  fromYen();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
$('#refresh').addEventListener('click', loadRate);

renderRate();
loadRate();
// 열어 둔 동안 5분마다, 다시 화면에 돌아오면 바로 새로 받는다
setInterval(() => document.visibilityState === 'visible' && loadRate(), 5 * 60 * 1000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && loadRate());

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
