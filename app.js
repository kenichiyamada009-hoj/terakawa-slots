'use strict';

// ===== ストレージ =====
const KEY = 'terakawa_records';

function getRecords() {
  return JSON.parse(localStorage.getItem(KEY) || '[]');
}

function saveRecords(list) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

function addRecord(data) {
  const list = getRecords();
  list.push({
    id: Date.now(),
    date: data.date,
    hall: data.hall.trim(),
    machine: data.machine.trim(),
    invest: Number(data.invest),
    recover: Number(data.recover),
    profit: Number(data.recover) - Number(data.invest),
    memo: data.memo.trim(),
  });
  saveRecords(list);
}

function deleteRecord(id) {
  saveRecords(getRecords().filter(r => r.id !== id));
}

// ===== 集計 =====
function todayStr() {
  return new Date().toLocaleDateString('sv-SE'); // YYYY-MM-DD
}

function calcStats() {
  const records = getRecords();
  const today = todayStr();
  const month = today.slice(0, 7);
  const sum = arr => arr.reduce((s, r) => s + r.profit, 0);
  return {
    today: sum(records.filter(r => r.date === today)),
    month: sum(records.filter(r => r.date.startsWith(month))),
    total: sum(records),
  };
}

// ===== フォーマット =====
function yen(n) {
  if (n === 0) return '±0円';
  return (n > 0 ? '+' : '') + n.toLocaleString() + '円';
}

function colorClass(n) {
  return n > 0 ? 'clr-win' : n < 0 ? 'clr-lose' : 'clr-even';
}

// ===== リアクション =====
const REACTIONS = [
  { threshold: 0,      img: 'assets/win.jpg',  msg: 'テラ川さん、今日は勝ちました。えらい。', level: 'win' },
  { threshold: -4999,  img: null,               msg: '本日は±0付近。お疲れ様です。',          level: 'neutral' },
  { threshold: -9999,  img: 'assets/lose.jpg',  msg: 'またやりましたね…',                     level: 'lose-mild' },
  { threshold: -19999, img: 'assets/lose.jpg',  msg: 'それはちょっと痛いですね。',             level: 'lose-mid' },
  { threshold: -Infinity, img: 'assets/lose.jpg', msg: '・・・', level: 'lose-heavy', fullscreen: true },
];

function getReaction(profit) {
  if (profit > 0) return REACTIONS[0];
  if (profit >= -4999) return REACTIONS[1];
  if (profit >= -9999) return REACTIONS[2];
  if (profit >= -19999) return REACTIONS[3];
  return REACTIONS[4];
}

function getBadge(total) {
  if (total >= 100000) return '&#127881; 伝説のテラ川';
  if (total >= 50000)  return '&#9971; 勝ち組テラ川';
  if (total >= 0)      return '&#128077; まあ悪くない';
  if (total >= -30000) return '&#128514; 人生の授業料';
  return '&#128128; 要相談';
}

// ===== ページ切替 =====
function switchPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('page-' + name).classList.add('active');
  document.querySelector('[data-page="' + name + '"]').classList.add('active');

  if (name === 'home') renderHome();
  if (name === 'history') renderHistory();
  if (name === 'graph') renderGraph();
}

// ===== ホーム描画 =====
let overlayShown = false;

function renderHome() {
  const stats = calcStats();

  setStatEl('stat-today', stats.today);
  setStatEl('stat-month', stats.month);
  setStatEl('stat-total', stats.total);

  document.getElementById('stat-badge').innerHTML = getBadge(stats.total);

  const rx = getReaction(stats.today);
  const imgEl = document.getElementById('reaction-img');
  const msgEl = document.getElementById('reaction-msg');

  if (rx.img) {
    imgEl.src = rx.img;
    imgEl.className = 'reaction-img' + (rx.level === 'lose-heavy' ? ' lvl-lose-heavy' : '');
  } else {
    imgEl.className = 'reaction-img hidden';
  }
  msgEl.textContent = rx.msg;

  if (rx.fullscreen && !overlayShown) {
    overlayShown = true;
    setTimeout(() => {
      document.getElementById('lose-overlay').classList.remove('hidden');
    }, 700);
  }
}

function setStatEl(id, val) {
  const el = document.getElementById(id);
  el.textContent = yen(val);
  el.className = el.className.replace(/clr-\S+/g, '') + ' ' + colorClass(val);
}

// ===== 履歴描画 =====
function renderHistory() {
  const records = getRecords().slice().reverse();
  const list = document.getElementById('history-list');
  const empty = document.getElementById('history-empty');

  if (records.length === 0) {
    list.innerHTML = '';
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';

  list.innerHTML = records.map(r => `
    <div class="history-item ${r.profit >= 0 ? 'win' : 'lose'}">
      <div class="history-info">
        <div class="history-date">${r.date}</div>
        <div class="history-machine">${escHtml(r.machine || '(機種名なし)')}</div>
        <div class="history-hall">${escHtml(r.hall || '')}</div>
      </div>
      <div class="history-profit">
        <span class="history-profit-val ${colorClass(r.profit)}">${yen(r.profit)}</span>
      </div>
      <button class="delete-btn" onclick="handleDelete(${r.id})">削除</button>
    </div>
  `).join('');
}

function handleDelete(id) {
  if (!confirm('この記録を削除しますか？')) return;
  deleteRecord(id);
  renderHistory();
}

function escHtml(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ===== グラフ描画 =====
let chartInst = null;

function renderGraph() {
  const records = getRecords();

  // 月別
  const monthMap = {};
  records.forEach(r => {
    const m = r.date.slice(0, 7);
    monthMap[m] = (monthMap[m] || 0) + r.profit;
  });
  const labels = Object.keys(monthMap).sort();
  const data = labels.map(m => monthMap[m]);

  const ctx = document.getElementById('monthly-chart').getContext('2d');
  if (chartInst) chartInst.destroy();

  if (labels.length === 0) {
    ctx.fillStyle = '#7b6a9a';
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('データがありません', ctx.canvas.width / 2, 80);
  } else {
    chartInst = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: labels.map(l => l.replace('-', '年') + '月'),
        datasets: [{
          label: '月別収支 (円)',
          data,
          backgroundColor: data.map(v => v >= 0 ? 'rgba(74,222,128,0.65)' : 'rgba(248,113,113,0.65)'),
          borderColor: data.map(v => v >= 0 ? '#4ade80' : '#f87171'),
          borderWidth: 1,
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        plugins: { legend: { labels: { color: '#e8e0f8', font: { size: 12 } } } },
        scales: {
          x: { ticks: { color: '#7b6a9a' }, grid: { color: 'rgba(255,255,255,0.04)' } },
          y: { ticks: { color: '#7b6a9a' }, grid: { color: 'rgba(255,255,255,0.04)' } },
        },
      },
    });
  }

  // 機種別ランキング
  const mMap = {};
  records.forEach(r => {
    const name = r.machine || '(不明)';
    if (!mMap[name]) mMap[name] = { profit: 0, count: 0 };
    mMap[name].profit += r.profit;
    mMap[name].count++;
  });
  const ranking = Object.entries(mMap).sort((a, b) => b[1].profit - a[1].profit).slice(0, 5);
  const box = document.getElementById('machine-ranking');

  if (ranking.length === 0) {
    box.innerHTML = '';
    return;
  }
  box.innerHTML = `
    <div class="ranking-title">機種別収支 TOP5</div>
    ${ranking.map(([name, d]) => `
      <div class="ranking-row">
        <span>${escHtml(name)}&nbsp;<small style="color:var(--muted)">(${d.count}回)</small></span>
        <span class="${colorClass(d.profit)}" style="font-weight:700">${yen(d.profit)}</span>
      </div>
    `).join('')}
  `;
}

// ===== フォーム =====
function setupForm() {
  const form     = document.getElementById('record-form');
  const investEl = document.getElementById('f-invest');
  const recEl    = document.getElementById('f-recover');
  const prevEl   = document.getElementById('profit-preview');

  document.getElementById('f-date').value = todayStr();

  function updatePreview() {
    const p = (Number(recEl.value) || 0) - (Number(investEl.value) || 0);
    prevEl.textContent = yen(p);
    prevEl.className = 'profit-preview-value ' + colorClass(p);
  }
  investEl.addEventListener('input', updatePreview);
  recEl.addEventListener('input', updatePreview);

  form.addEventListener('submit', e => {
    e.preventDefault();
    addRecord({
      date: document.getElementById('f-date').value,
      hall: document.getElementById('f-hall').value,
      machine: document.getElementById('f-machine').value,
      invest: investEl.value,
      recover: recEl.value,
      memo: document.getElementById('f-memo').value,
    });
    form.reset();
    document.getElementById('f-date').value = todayStr();
    prevEl.textContent = '±0円';
    prevEl.className = 'profit-preview-value clr-even';
    switchPage('home');
  });
}

// ===== 大負けオーバーレイ =====
function setupOverlay() {
  document.getElementById('lose-overlay').addEventListener('click', () => {
    document.getElementById('lose-overlay').classList.add('hidden');
  });
}

// ===== 初期化 =====
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => switchPage(btn.dataset.page));
});

setupForm();
setupOverlay();
renderHome();

// Service Worker登録
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
