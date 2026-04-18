/* =========================================
   STOCKTERM — script.js
   Alpha Vantage 무료 API 연동
   
   ▶ API 키 발급: https://www.alphavantage.co/support/#api-key
   ▶ 아래 API_KEY 변수에 발급받은 키를 입력하세요.
   ▶ 무료 티어: 하루 25회, 분당 5회 요청 제한
   ========================================= */

// =====================
// ⚙️  설정 — 여기에 API 키 입력
// =====================
const API_KEY = 'S2985FRY6V7QOPW2'; // 'demo' = AAPL 테스트 전용 / 실제 사용 시 본인 키 입력

const BASE_URL = 'https://www.alphavantage.co/query';

// =====================
// 상태
// =====================
let currentChart = null;
let currentTicker = '';
let currentInterval = '5min';

// =====================
// DOM 요소
// =====================
const tickerInput   = document.getElementById('tickerInput');
const searchBtn     = document.getElementById('searchBtn');
const statusBar     = document.getElementById('statusBar');
const statusMsg     = document.getElementById('statusMsg');
const dataPanel     = document.getElementById('dataPanel');
const welcomeScreen = document.getElementById('welcomeScreen');
const clockEl       = document.getElementById('clock');
const marketStatusEl= document.getElementById('marketStatus');

// =====================
// 시계 & 마켓 상태
// =====================
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  clockEl.textContent = `${h}:${m}:${s}`;

  // 미국 동부 시간 기준 마켓 오픈 판단 (UTC-5 or UTC-4)
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60000;
  const etOffset = isDST(now) ? -4 : -5;
  const etNow = new Date(utcMs + etOffset * 3600000);
  const etHour = etNow.getHours() + etNow.getMinutes() / 60;
  const isWeekday = etNow.getDay() >= 1 && etNow.getDay() <= 5;
  const isOpen = isWeekday && etHour >= 9.5 && etHour < 16;

  marketStatusEl.textContent = isOpen ? '● MARKET OPEN' : '○ MARKET CLOSED';
  marketStatusEl.className = 'market-status ' + (isOpen ? 'open' : 'closed');
}

function isDST(date) {
  const jan = new Date(date.getFullYear(), 0, 1).getTimezoneOffset();
  const jul = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
  return Math.max(jan, jul) !== date.getTimezoneOffset();
}

setInterval(updateClock, 1000);
updateClock();

// =====================
// 타이프라이터 효과
// =====================
const messages = [
  '티커를 입력하고 미국 주식을 실시간으로 조회하세요...',
  'AAPL, TSLA, MSFT, NVDA, AMZN...',
  'Alpha Vantage API 연동 / 무료 25 req/day',
];
let msgIdx = 0;
let charIdx = 0;
let typing = true;

function typewriter() {
  const el = document.getElementById('typewriterText');
  if (!el) return;
  const msg = messages[msgIdx];

  if (typing) {
    el.textContent = msg.substring(0, charIdx + 1);
    charIdx++;
    if (charIdx >= msg.length) {
      typing = false;
      setTimeout(typewriter, 2000);
      return;
    }
  } else {
    el.textContent = msg.substring(0, charIdx - 1);
    charIdx--;
    if (charIdx <= 0) {
      typing = true;
      msgIdx = (msgIdx + 1) % messages.length;
      setTimeout(typewriter, 400);
      return;
    }
  }
  setTimeout(typewriter, typing ? 50 : 25);
}
typewriter();

// =====================
// 이벤트
// =====================
searchBtn.addEventListener('click', () => {
  const ticker = tickerInput.value.trim().toUpperCase();
  if (ticker) loadStock(ticker);
});

tickerInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const ticker = tickerInput.value.trim().toUpperCase();
    if (ticker) loadStock(ticker);
  }
});

document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const ticker = btn.dataset.ticker;
    tickerInput.value = ticker;
    loadStock(ticker);
  });
});

document.querySelectorAll('.chart-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.chart-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentInterval = btn.dataset.interval;
    if (currentTicker) loadChart(currentTicker, currentInterval);
  });
});

// =====================
// 메인 로드
// =====================
async function loadStock(ticker) {
  currentTicker = ticker;
  showStatus(`<span class="spinner"></span> ${ticker} 데이터 조회 중...`);
  welcomeScreen.style.display = 'none';
  dataPanel.style.display = 'none';

  try {
    const [quoteData, chartData] = await Promise.all([
      fetchQuote(ticker),
      fetchIntraday(ticker, currentInterval)
    ]);

    renderQuote(ticker, quoteData);
    renderChart(chartData, currentInterval);
    hideStatus();
    dataPanel.style.display = 'block';
  } catch (err) {
    showStatus(`⚠ 오류: ${err.message}`);
    console.error(err);
  }
}

// =====================
// API 호출
// =====================
async function fetchQuote(ticker) {
  const url = `${BASE_URL}?function=GLOBAL_QUOTE&symbol=${ticker}&apikey=${API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  if (data['Note']) throw new Error('API 호출 한도 초과 (분당 5회). 잠시 후 재시도하세요.');
  if (data['Information']) throw new Error('무료 일일 한도(25회) 초과. 내일 다시 시도하거나 유료 플랜으로 업그레이드하세요.');
  if (!data['Global Quote'] || !data['Global Quote']['05. price']) {
    throw new Error(`"${ticker}" 티커를 찾을 수 없습니다.`);
  }

  return data['Global Quote'];
}

async function fetchIntraday(ticker, interval) {
  const url = `${BASE_URL}?function=TIME_SERIES_INTRADAY&symbol=${ticker}&interval=${interval}&outputsize=compact&apikey=${API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  if (data['Note']) throw new Error('API 호출 한도 초과');
  const key = `Time Series (${interval})`;
  if (!data[key]) return null;

  return data[key];
}

async function loadChart(ticker, interval) {
  try {
    showStatus(`<span class="spinner"></span> 차트 업데이트 중...`);
    const chartData = await fetchIntraday(ticker, interval);
    renderChart(chartData, interval);
    hideStatus();
  } catch(e) {
    showStatus(`⚠ 차트 로드 실패: ${e.message}`);
  }
}

// =====================
// 렌더링 — 시세
// =====================
function renderQuote(ticker, q) {
  const price     = parseFloat(q['05. price']);
  const open      = parseFloat(q['02. open']);
  const high      = parseFloat(q['03. high']);
  const low       = parseFloat(q['04. low']);
  const prevClose = parseFloat(q['08. previous close']);
  const change    = parseFloat(q['09. change']);
  const changePct = parseFloat(q['10. change percent']);
  const volume    = parseInt(q['06. volume']);
  const weekHigh  = parseFloat(q['03. high']); // API 무료티어에서 52주 별도 제공 안함

  document.getElementById('tickerSymbol').textContent = ticker;
  document.getElementById('companyName').textContent  = q['01. symbol'] ? `${q['01. symbol']} · US EQUITY` : ticker;

  // 가격 플래시 애메이션
  const priceEl = document.getElementById('currentPrice');
  const oldPrice = parseFloat(priceEl.textContent.replace(/[^0-9.]/g, '')) || 0;
  priceEl.textContent = `$${price.toFixed(2)}`;
  if (oldPrice && price > oldPrice) {
    priceEl.classList.remove('price-flash-down');
    priceEl.classList.add('price-flash-up');
    setTimeout(() => priceEl.classList.remove('price-flash-up'), 600);
  } else if (oldPrice && price < oldPrice) {
    priceEl.classList.remove('price-flash-up');
    priceEl.classList.add('price-flash-down');
    setTimeout(() => priceEl.classList.remove('price-flash-down'), 600);
  }

  const changeEl = document.getElementById('priceChange');
  const sign = change >= 0 ? '+' : '';
  document.getElementById('changeAmt').textContent = `${sign}${change.toFixed(2)}`;
  document.getElementById('changePct').textContent = `(${sign}${changePct.toFixed(2)}%)`;
  changeEl.className = `price-change ${change >= 0 ? 'positive' : 'negative'}`;

  document.getElementById('openPrice').textContent  = `$${open.toFixed(2)}`;
  document.getElementById('prevClose').textContent  = `$${prevClose.toFixed(2)}`;
  document.getElementById('dayHigh').textContent    = `$${high.toFixed(2)}`;
  document.getElementById('dayLow').textContent     = `$${low.toFixed(2)}`;
  document.getElementById('volume').textContent     = formatVolume(volume);
  document.getElementById('weekHigh').textContent   = `$${high.toFixed(2)}`;

  // 스탯 바
  document.getElementById('dayRange').textContent   = `$${low.toFixed(2)} — $${high.toFixed(2)}`;
  document.getElementById('trendIndicator').textContent = change >= 0 ? '▲ BULLISH' : '▼ BEARISH';
  document.getElementById('trendIndicator').style.color = change >= 0
    ? 'var(--accent-green)' : 'var(--accent-red)';

  // 모멘텀 바 (당일 저점~고점 범위 내 현재 위치)
  const range = high - low;
  const momentum = range > 0 ? ((price - low) / range) * 100 : 50;
  const fillEl = document.getElementById('momentumFill');
  fillEl.style.width = `${momentum.toFixed(0)}%`;
  fillEl.className = `momentum-fill ${change < 0 ? 'bearish' : ''}`;

  const now = new Date();
  document.getElementById('lastUpdate').textContent =
    `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
}

// =====================
// 렌더링 — 차트
// =====================
function renderChart(timeSeries, interval) {
  if (!timeSeries) {
    document.getElementById('chartDataPoints').textContent = 'NO DATA';
    return;
  }

  const entries = Object.entries(timeSeries)
    .sort(([a], [b]) => new Date(a) - new Date(b))
    .slice(-78); // 최대 78개 (약 6.5시간 5분봉)

  const labels = entries.map(([time]) => {
    const d = new Date(time);
    return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  });

  const closes = entries.map(([, v]) => parseFloat(v['4. close']));
  const opens  = entries.map(([, v]) => parseFloat(v['1. open']));
  const highs  = entries.map(([, v]) => parseFloat(v['2. high']));
  const lows   = entries.map(([, v]) => parseFloat(v['3. low']));

  const firstClose = closes[0];
  const isUp = closes[closes.length - 1] >= firstClose;
  const lineColor = isUp ? '#00ff41' : '#ff3b3b';
  const glowColor = isUp ? 'rgba(0,255,65,0.15)' : 'rgba(255,59,59,0.15)';

  const minPrice = Math.min(...lows);
  const maxPrice = Math.max(...highs);
  const rangePad = (maxPrice - minPrice) * 0.05;

  // 캔버스
  const ctx = document.getElementById('priceChart').getContext('2d');

  // 그라디언트
  const gradient = ctx.createLinearGradient(0, 0, 0, 300);
  gradient.addColorStop(0, isUp ? 'rgba(0,255,65,0.25)' : 'rgba(255,59,59,0.2)');
  gradient.addColorStop(1, 'transparent');

  if (currentChart) {
    currentChart.destroy();
    currentChart = null;
  }

  currentChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: [{
        label: 'CLOSE',
        data: closes,
        borderColor: lineColor,
        borderWidth: 1.5,
        backgroundColor: gradient,
        fill: true,
        tension: 0.3,
        pointRadius: 0,
        pointHoverRadius: 4,
        pointHoverBackgroundColor: lineColor,
        pointHoverBorderColor: '#fff',
        pointHoverBorderWidth: 1,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 800,
        easing: 'easeInOutQuart',
      },
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(10,18,10,0.95)',
          borderColor: lineColor,
          borderWidth: 1,
          titleColor: '#5a8c5a',
          bodyColor: '#c8ffc8',
          titleFont: { family: 'Share Tech Mono', size: 11 },
          bodyFont: { family: 'Share Tech Mono', size: 12 },
          padding: 10,
          callbacks: {
            label: (ctx) => `  $${ctx.raw.toFixed(2)}`,
          }
        },
      },
      scales: {
        x: {
          grid: {
            color: 'rgba(26,47,26,0.6)',
            tickLength: 0,
          },
          ticks: {
            color: '#2d4d2d',
            font: { family: 'Share Tech Mono', size: 10 },
            maxTicksLimit: 8,
            maxRotation: 0,
          },
          border: { color: '#1a2f1a' },
        },
        y: {
          position: 'right',
          grid: {
            color: 'rgba(26,47,26,0.4)',
          },
          ticks: {
            color: '#5a8c5a',
            font: { family: 'Share Tech Mono', size: 10 },
            callback: (v) => `$${v.toFixed(2)}`,
            maxTicksLimit: 6,
          },
          border: { color: '#1a2f1a' },
          min: minPrice - rangePad,
          max: maxPrice + rangePad,
        }
      }
    }
  });

  document.getElementById('chartDataPoints').textContent = `${closes.length} DATAPOINTS`;
  document.getElementById('chartRange').textContent =
    `RANGE: $${minPrice.toFixed(2)} – $${maxPrice.toFixed(2)}`;
}

// =====================
// 유틸
// =====================
function formatVolume(v) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000)     return `${(v / 1_000).toFixed(1)}K`;
  return v.toString();
}

function showStatus(msg) {
  statusMsg.innerHTML = msg;
  statusBar.style.display = 'block';
}

function hideStatus() {
  statusBar.style.display = 'none';
}

// =====================
// 초기 로드 — demo 키면 AAPL 자동 조회
// =====================
if (API_KEY === 'demo') {
  setTimeout(() => {
    tickerInput.value = 'IBM';
    loadStock('IBM');
  }, 1200);
}
