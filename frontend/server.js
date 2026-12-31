const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const cron = require('node-cron');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

const users = new Map();
const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

app.post('/api/register', (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'Vui lòng nhập tên tài khoản!' });

  if (users.has(username)) {
    const user = users.get(username);
    if (user.status === 'LOCKED') {
      return res.status(403).json({ error: 'Tài khoản đã bị khóa do quá 24h chưa liên kết SĐT!' });
    }
    return res.json(user);
  }

  const newUser = {
    username,
    coins: 10000000,
    phone: null,
    phoneLinked: false,
    createdAt: Date.now(),
    status: 'ACTIVE'
  };
  users.set(username, newUser);
  res.json(newUser);
});

app.post('/api/link-phone', (req, res) => {
  const { username, phone } = req.body;
  const user = users.get(username);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy tài khoản' });
  if (user.status === 'LOCKED') return res.status(403).json({ error: 'Tài khoản đã bị khóa' });

  user.phone = phone;
  user.phoneLinked = true;
  res.json({ message: 'Liên kết SĐT thành công!', user });
});

cron.schedule('*/10 * * * *', () => {
  const now = Date.now();
  users.forEach((user) => {
    if (!user.phoneLinked && user.status === 'ACTIVE' && (now - user.createdAt >= TWENTY_FOUR_HOURS)) {
      user.status = 'LOCKED';
    }
  });
});

let gameState = {
  sessionId: 1001,
  phase: 'BETTING',
  timeLeft: 35,
  totalTai: 125000000,
  totalXiu: 118000000,
  dice: [6, 6, 6],
  result: 'TÀI',
  history: ['🔴', '🔵', '🔴', '🔴', '🔵']
};

setInterval(() => {
  gameState.timeLeft -= 1;

  if (gameState.phase === 'BETTING' && gameState.timeLeft > 2) {
    gameState.totalTai += Math.floor(Math.random() * 45) * 100000;
    gameState.totalXiu += Math.floor(Math.random() * 45) * 100000;
  }

  if (gameState.timeLeft <= 0 && gameState.phase === 'BETTING') {
    gameState.phase = 'RESULT';
    gameState.timeLeft = 10;
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const d3 = Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2 + d3;
    gameState.dice = [d1, d2, d3];
    gameState.result = sum >= 11 ? 'TÀI' : 'XỈU';
    gameState.history.push(sum >= 11 ? '🔴' : '🔵');
    if (gameState.history.length > 16) gameState.history.shift();
  } else if (gameState.timeLeft <= 0 && gameState.phase === 'RESULT') {
    gameState.sessionId += 1;
    gameState.phase = 'BETTING';
    gameState.timeLeft = 35;
    gameState.totalTai = Math.floor(Math.random() * 20) * 1000000;
    gameState.totalXiu = Math.floor(Math.random() * 20) * 1000000;
  }

  io.emit('game_tick', gameState);
}, 1000);

const HTML_UI = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>TM79.WIN - Cổng Game Giải Trí Xu Ảo Tết</title>
  <script src="https://tailwindcss.com"></script>
  <script src="/socket.io/socket.io.js"></script>
  <style>
    @import url('https://googleapis.com');
    body { font-family: 'Montserrat', sans-serif; background: #1a0202; color: #fff; overflow-x: hidden; user-select: none; }
    .tet-bg { background: radial-gradient(circle at top, #850a0a 0%, #3d0404 55%, #140101 100%); }
    .gold-border { border: 2px solid #facc15; box-shadow: 0 0 18px rgba(250, 204, 21, 0.35); }
    .gold-text { background: linear-gradient(to bottom, #fef08a, #eab308, #ca8a04); -webkit-background-clip: text; -webkit-text-fill-color: transparent; }
    @keyframes fall { 0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; } 100% { transform: translateY(110vh) rotate(360deg); opacity: 0.3; } }
    .petal { position: fixed; top: -10%; pointer-events: none; z-index: 1; animation: fall linear infinite; }
  </style>
</head>
<body class="tet-bg min-h-screen relative">
  <div id="petals-container"></div>

  <!-- MÀN HÌNH LOADING TẾT -->
  <div id="screen-loading" class="fixed inset-0 z-50 tet-bg flex flex-col items-center justify-center p-6 text-center">
    <div class="mb-2 text-yellow-300 text-xs tracking-widest uppercase font-bold">Chào Xuân Mới • Giải Trí 18+</div>
    <div class="w-40 h-40 rounded-full gold-border bg-gradient-to-b from-red-800 to-red-950 flex flex-col items-center justify-center shadow-2xl mb-6">
      <span class="text-4xl">👑</span>
      <h1 class="text-4xl font-black gold-text tracking-wider">TM79</h1>
      <span class="bg-red-600 text-yellow-300 text-xs font-extrabold px-3 py-0.5 rounded-full mt-1 border border-yellow-400">TM79.WIN</span>
    </div>
    <p class="text-yellow-200 text-sm mb-4 max-w-md">TM79 là game xu giải trí không thể rút tiền hay đổi thưởng.</p>
    <div class="w-full max-w-md bg-black/60 h-4 rounded-full p-0.5 gold-border overflow-hidden">
      <div id="load-bar" class="h-full bg-gradient-to-r from-yellow-500 via-amber-300 to-yellow-500 rounded-full transition-all duration-200" style="width: 10%"></div>
    </div>
    <p id="load-text" class="text-xs text-yellow-400 mt-2">Đang kết nối đến máy chủ ... 10%</p>
  </div>

  <!-- MÀN HÌNH ĐĂNG NHẬP -->
  <div id="screen-auth" class="hidden fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
    <div class="w-full max-w-md bg-gradient-to-b from-red-900 to-red-950 rounded-2xl p-6 gold-border text-center">
      <h2 class="text-2xl font-black gold-text mb-1">CHÀO MỪNG ĐẾN TM79.WIN</h2>
      <p class="text-xs text-yellow-200 mb-5">Tặng ngay <span class="text-yellow-400 font-bold">10.000.000 Xu Ảo</span> cho tân thủ trải nghiệm</p>
      <input id="input-username" type="text" placeholder="Nhập tên nhân vật của bạn..." class="w-full px-4 py-3 rounded-xl bg-black/50 border border-yellow-500/60 text-white text-center font-bold mb-4 focus:outline-none focus:border-yellow-300" />
      <button onclick="registerUser()" class="w-full py-3 rounded-xl bg-gradient-to-r from-yellow-500 to-amber-600 text-red-950 font-black text-lg shadow-lg hover:brightness-110 active:scale-95 transition">VÀO SẢNH NHẬN 10 TRIỆU XU</button>
    </div>
  </div>

  <!-- SẢNH CHÍNH TẾT TM79.WIN -->
  <div id="screen-lobby" class="hidden relative z-10 max-w-6xl mx-auto p-3 md:p-6 flex flex-col min-h-screen justify-between">
    <header class="flex flex-wrap items-center justify-between gap-3 bg-black/50 p-3 rounded-2xl gold-border">
      <div class="flex items-center gap-3">
        <div class="w-12 h-12 rounded-full bg-gradient-to-tr from-yellow-500 to-red-600 p-0.5">
          <div class="w-full h-full rounded-full bg-red-950 flex items-center justify-center font-black text-yellow-400">VIP</div>
        </div>
        <div>
          <div class="flex items-center gap-2">
            <span id="ui-username" class="font-extrabold text-yellow-300 text-sm md:text-base">Player</span>
            <span id="ui-phone-badge" class="text-[10px] px-2 py-0.5 rounded bg-red-600/80 text-white border border-red-400">Chưa liên kết SĐT (Khóa sau 24h)</span>
          </div>
          <div class="flex items-center gap-2 mt-0.5">
            <span class="text-yellow-400 font-black text-base md:text-xl">🪙 <span id="ui-coins">10,000,000</span></span>
            <button onclick="claimFreeCoins()" class="text-[11px] bg-green-600 hover:bg-green-500 px-2 py-0.5 rounded font-bold text-white">+ Nhận Xu Free</button>
          </div>
        </div>
      </div>

      <div class="text-center hidden md:block">
        <h1 class="text-3xl font-black gold-text tracking-widest">👑 TM79</h1>
        <span class="text-[11px] text-yellow-200">Cổng Game Giải Trí Xu Ảo • Không Đổi Thưởng</span>
      </div>

      <button onclick="openPhoneModal()" class="px-3 py-2 rounded-xl bg-gradient-to-b from-yellow-400 to-amber-600 text-red-950 font-extrabold text-xs shadow hover:brightness-110">📱 Liên Kết SĐT</button>
    </header>

    <main class="grid grid-cols-1 md:grid-cols-12 gap-4 my-6 items-stretch">
      <div class="md:col-span-3 bg-gradient-to-b from-red-800 via-red-950 to-black rounded-2xl p-4 gold-border flex flex-col items-center justify-between text-center">
        <div class="mt-2">
          <div class="text-3xl">👑</div>
          <div class="text-3xl font-black gold-text">TM79</div>
          <div class="inline-block bg-black/70 border border-yellow-400 px-3 py-1 rounded-lg text-yellow-400 font-black text-xl tracking-widest my-2">7 • 9</div>
        </div>
        <div>
          <p class="text-xs text-yellow-200 uppercase tracking-wider">Website Chính Chủ</p>
          <div class="mt-1 px-4 py-1.5 rounded-full bg-red-600 border-2 border-yellow-300 font-black text-white text-sm shadow-lg">TM79.WIN</div>
        </div>
        <p class="text-[10px] text-yellow-300/80 mt-3">Xu ảo giải trí miễn phí 100%</p>
      </div>

      <div class="md:col-span-9 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div onclick="openGame('taixiu')" class="cursor-pointer group relative rounded-2xl overflow-hidden gold-border bg-gradient-to-br from-red-900 to-black p-5 flex flex-col justify-between hover:scale-[1.02] transition">
          <div class="flex justify-between items-start">
            <span class="bg-yellow-500 text-red-950 text-[10px] font-black px-2.5 py-0.5 rounded-full">LIVE 24/24</span>
            <span class="text-xs text-yellow-300 font-bold">Phiên #<span id="lobby-session">1001</span></span>
          </div>
          <div class="my-4 text-center">
            <div class="text-5xl mb-2 group-hover:scale-110 transition">🎲🎲🎲</div>
            <h3 class="text-2xl font-black gold-text">TÀI XỈU TẾT</h3>
            <p class="text-xs text-yellow-200 mt-1">Đồng bộ thời gian thực toàn cầu</p>
          </div>
          <div class="bg-black/60 rounded-xl p-2 text-center border border-yellow-500/40">
            <span class="text-xs text-yellow-400 font-bold">BẤM ĐỂ VÀO BÀN CHƠI NGAY</span>
          </div>
        </div>

        <div onclick="openGame('slots')" class="cursor-pointer group relative rounded-2xl overflow-hidden gold-border bg-gradient-to-br from-amber-900 via-red-950 to-black p-5 flex flex-col justify-between hover:scale-[1.02] transition">
          <div class="flex justify-between items-start">
            <span class="bg-red-600 text-yellow-300 text-[10px] font-black px-2.5 py-0.5 rounded-full border border-yellow-400">NỔ HŨ TẾT</span>
            <span class="text-xs text-yellow-300 font-bold">Hũ: 88,888,888</span>
          </div>
          <div class="my-4 text-center">
            <div class="text-5xl mb-2 group-hover:scale-110 transition">🧧🏮💰</div>
            <h3 class="text-2xl font-black gold-text">QUAY HŨ THẦN TÀI</h3>
            <p class="text-xs text-yellow-200 mt-1">Quay nhận lộc đầu xuân bằng xu ảo</p>
          </div>
          <div class="bg-black/60 rounded-xl p-2 text-center border border-yellow-500/40">
            <span class="text-xs text-yellow-400 font-bold">BẤM ĐỂ QUAY HŨ NGAY</span>
          </div>
        </div>
      </div>
    </main>

    <footer class="text-center text-[11px] text-yellow-300/80 bg-black/40 py-2 px-4 rounded-xl border border-yellow-500/20">
      TM79.WIN là cổng game mô phỏng giải trí bằng xu ảo miễn phí. Tuyệt đối không quy đổi tiền mặt, thẻ cào hay hiện vật.
    </footer>
  </div>

  <!-- MODAL TÀI XỈU -->
  <div id="modal-taixiu" class="hidden fixed inset-0 z-40 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3">
    <div class="w-full max-w-2xl bg-gradient-to-b from-red-900 to-red-950 rounded-3xl p-5 gold-border relative">
      <button onclick="closeGames()" class="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-yellow-400 font-black">✕</button>
      <div class="text-center mb-4">
        <h3 class="text-2xl font-black gold-text">TÀI XỈU TẾT • PHIÊN #<span id="tx-session">1001</span></h3>
        <p id="tx-status" class="text-xs text-yellow-300 font-bold mt-1">Đang nhận cược xu ảo...</p>
      </div>

      <div class="grid grid-cols-3 gap-3 items-center my-4">
        <div class="bg-black/50 p-4 rounded-2xl border-2 border-yellow-500 text-center">
          <div class="text-3xl font-black text-yellow-400">TÀI</div>
          <div class="text-[11px] text-gray-300 mb-2">(11 - 17 điểm)</div>
          <div class="text-xs text-yellow-200 mb-2">Tổng: <span id="tx-total-tai" class="font-bold">0</span></div>
          <div class="text-xs text-green-400 font-bold mb-3">Bạn đặt: <span id="tx-my-tai">0</span></div>
          <button onclick="placeBet('TAI')" class="w-full py-2 rounded-xl bg-yellow-500 text-red-950 font-black text-sm hover:brightness-110">ĐẶT TÀI</button>
        </div>

        <div class="flex flex-col items-center justify-center">
          <div class="w-28 h-28 rounded-full bg-gradient-to-b from-amber-400 to-yellow-700 p-1 shadow-2xl flex items-center justify-center">
            <div class="w-full h-full rounded-full bg-red-950 flex flex-col items-center justify-center">
              <span id="tx-timer" class="text-4xl font-black text-white">35</span>
              <div id="tx-dice-box" class="hidden text-lg font-black text-yellow-300 mt-1">6 • 6 • 6</div>
            </div>
          </div>
          <div id="tx-result-text" class="mt-2 font-black text-yellow-300 text-sm h-5"></div>
        </div>

        <div class="bg-black/50 p-4 rounded-2xl border-2 border-red-400 text-center">
          <div class="text-3xl font-black text-red-400">XỈU</div>
          <div class="text-[11px] text-gray-300 mb-2">(4 - 10 điểm)</div>
          <div class="text-xs text-yellow-200 mb-2">Tổng: <span id="tx-total-xiu" class="font-bold">0</span></div>
          <div class="text-xs text-green-400 font-bold mb-3">Bạn đặt: <span id="tx-my-xiu">0</span></div>
          <button onclick="placeBet('XIU')" class="w-full py-2 rounded-xl bg-red-500 text-white font-black text-sm hover:brightness-110">ĐẶT XỈU</button>
        </div>
      </div>

      <div class="flex flex-wrap justify-center gap-2 mt-4">
        <button onclick="selectedChip=100000" class="px-3 py-1.5 rounded-lg bg-black/60 border border-yellow-400 text-xs font-bold text-yellow-300">100K</button>
        <button onclick="selectedChip=500000" class="px-3 py-1.5 rounded-lg bg-black/60 border border-yellow-400 text-xs font-bold text-yellow-300">500K</button>
        <button onclick="selectedChip=1000000" class="px-3 py-1.5 rounded-lg bg-yellow-500 text-red-950 text-xs font-black">1M</button>
        <button onclick="selectedChip=5000000" class="px-3 py-1.5 rounded-lg bg-black/60 border border-yellow-400 text-xs font-bold text-yellow-300">5M</button>
      </div>
      <div class="mt-3 text-center text-xs text-yellow-200">Lịch sử phiên gần nhất: <span id="tx-history" class="font-bold tracking-widest">🔴🔵🔴🔴🔵</span></div>
    </div>
  </div>

  <!-- MODAL QUAY HŨ -->
  <div id="modal-slots" class="hidden fixed inset-0 z-40 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3">
    <div class="w-full max-w-md bg-gradient-to-b from-red-900 to-red-950 rounded-3xl p-6 gold-border relative text-center">
      <button onclick="closeGames()" class="absolute top-3 right-3 w-8 h-8 rounded-full bg-black/60 text-yellow-400 font-black">✕</button>
      <h3 class="text-2xl font-black gold-text mb-1">QUAY HŨ THẦN TÀI</h3>
      <p class="text-xs text-yellow-200 mb-4">Mức quay: 500.000 xu ảo / lượt</p>
      <div class="grid grid-cols-3 gap-3 bg-black/60 p-4 rounded-2xl gold-border mb-4 text-5xl">
        <div id="slot-1" class="bg-red-950 py-4 rounded-xl border border-yellow-500/40">🧧</div>
        <div id="slot-2" class="bg-red-950 py-4 rounded-xl border border-yellow-500/40">💰</div>
        <div id="slot-3" class="bg-red-950 py-4 rounded-xl border border-yellow-500/40">🏮</div>
      </div>
      <p id="slot-msg" class="text-sm font-bold text-yellow-300 h-6 mb-3">Bấm QUAY để thử vận may đầu năm!</p>
      <button onclick="spinSlots()" class="w-full py-3 rounded-xl bg-gradient-to-r from-yellow-400 to-amber-600 text-red-950 font-black text-lg shadow-lg active:scale-95 transition">QUAY HŨ NGAY (500K)</button>
    </div>
  </div>

  <!-- MODAL LIÊN KẾT SĐT -->
  <div id="modal-phone" class="hidden fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
    <div class="w-full max-w-sm bg-red-950 rounded-2xl p-5 gold-border text-center relative">
      <button onclick="closePhoneModal()" class="absolute top-2 right-3 text-yellow-400 font-bold">✕</button>
      <h3 class="text-xl font-black gold-text mb-2">LIÊN KẾT SỐ ĐIỆN THOẠI</h3>
      <p class="text-xs text-yellow-200 mb-4">Bảo vệ tài khoản vĩnh viễn, không bị khóa tự động sau 24 giờ.</p>
      <div class="flex gap-2 mb-4">
        <select id="phone-code" class="bg-black/60 border border-yellow-500 rounded-xl px-2 py-2 text-sm font-bold text-yellow-300">
          <option value="+84">+84 (VN)</option>
          <option value="+1">+1 (US)</option>
          <option value="+81">+81 (JP)</option>
          <option value="+82">+82 (KR)</option>
        </select>
        <input id="phone-number" type="tel" placeholder="Nhập số điện thoại..." class="w-full bg-black/60 border border-yellow-500 rounded-xl px-3 py-2 text-sm text-white focus:outline-none" />
      </div>
      <button onclick="submitPhone()" class="w-full py-2.5 rounded-xl bg-yellow-500 text-red-950 font-black text-sm">XÁC NHẬN LIÊN KẾT</button>
    </div>
  </div>

  <script>
    const socket = io();
    let currentUser = { username: "Khách", coins: 10000000, phoneLinked: false };
    let selectedChip = 1000000;
    let myBetTai = 0, myBetXiu = 0;
    let currentPhase = 'BETTING';
    let paidThisRound = false;

    const petalsBox = document.getElementById('petals-container');
    const icons = ['🌸', '🌼', '✨', '🧧'];
    for (let i = 0; i < 18; i++) {
      const el = document.createElement('div');
      el.className = 'petal text-lg';
      el.innerText = icons[i % icons.length];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.animationDuration = (6 + Math.random() * 6) + 's';
      el.style.animationDelay = Math.random() * 5 + 's';
      petalsBox.appendChild(el);
    }

    let progress = 10;
    const loadInterval = setInterval(() => {
      progress += 18;
      if (progress >= 100) {
        progress = 100;
        clearInterval(loadInterval);
        setTimeout(() => {
          document.getElementById('screen-loading').classList.add('hidden');
          document.getElementById('screen-auth').classList.remove('hidden');
        }, 300);
      }
      document.getElementById('load-bar').style.width = progress + '%';
      document.getElementById('load-text').innerText = 'Đang kết nối đến máy chủ ... ' + progress + '%';
    }, 220);

    function updateUI() {
      document.getElementById('ui-username').innerText = currentUser.username;
      document.getElementById('ui-coins').innerText = currentUser.coins.toLocaleString('en-US');
      if (currentUser.phoneLinked) {
        const badge = document.getElementById('ui-phone-badge');
        badge.innerText = 'Đã bảo vệ SĐT ✓';
        badge.className = 'text-[10px] px-2 py-0.5 rounded bg-green-600 text-white font-bold';
      }
    }

    async function registerUser() {
      const name = document.getElementById('input-username').value.trim();
      if (!name) return alert('Vui lòng nhập tên nhân vật!');
      const res = await fetch('/api/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: name })
      });
      const data = await res.json();
      if (!res.ok) return alert(data.error);
      currentUser = data;
      document.getElementById('screen-auth').classList.add('hidden');
      document.getElementById('screen-lobby').classList.remove('hidden');
      updateUI();
    }

    function claimFreeCoins() {
      currentUser.coins += 5000000;
      updateUI();
      alert('Bạn vừa nhận thêm 5.000.000 xu ảo giải trí!');
    }

    function openPhoneModal() { document.getElementById('modal-phone').classList.remove('hidden'); }
    function closePhoneModal() { document.getElementById('modal-phone').classList.add('hidden'); }

    async function submitPhone() {
      const code = document.getElementById('phone-code').value;
      const num = document.getElementById('phone-number').value.trim();
      if (num.length < 7) return alert('Số điện thoại chưa hợp lệ!');
      const fullPhone = code + num;
      await fetch('/api/link-phone', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: currentUser.username, phone: fullPhone })
      });
      currentUser.phoneLinked = true;
      updateUI();
      closePhoneModal();
      alert('Đã liên kết số ' + fullPhone + ' thành công! Tài khoản được lưu vĩnh viễn.');
    }

    function openGame(type) {
      document.getElementById(type === 'taixiu' ? 'modal-taixiu' : 'modal-slots').classList.remove('hidden');
    }
    function closeGames() {
      document.getElementById('modal-taixiu').classList.add('hidden');
      document.getElementById('modal-slots').classList.add('hidden');
    }

    function placeBet(side) {
      if (currentPhase !== 'BETTING') return alert('Đã hết thời gian đặt cược phiên này!');
      if (currentUser.coins < selectedChip) return alert('Không đủ xu ảo! Bấm "+ Nhận Xu Free" ở sảnh.');
      currentUser.coins -= selectedChip;
      if (side === 'TAI') myBetTai += selectedChip;
      else myBetXiu += selectedChip;
      document.getElementById('tx-my-tai').innerText = myBetTai.toLocaleString('en-US');
      document.getElementById('tx-my-xiu').innerText = myBetXiu.toLocaleString('en-US');
      updateUI();
    }

    socket.on('game_tick', (state) => {
      currentPhase = state.phase;
      document.getElementById('lobby-session').innerText = state.sessionId;
      document.getElementById('tx-session').innerText = state.sessionId;
      document.getElementById('tx-timer').innerText = state.timeLeft;
      document.getElementById('tx-total-tai').innerText = state.totalTai.toLocaleString('en-US');
      document.getElementById('tx-total-xiu').innerText = state.totalXiu.toLocaleString('en-US');
      document.getElementById('tx-history').innerText = state.history.join('');

      if (state.phase === 'RESULT') {
        document.getElementById('tx-status').innerText = 'ĐÃ MỞ BÁT - KẾT QUẢ PHIÊN';
        document.getElementById('tx-dice-box').innerText = state.dice.join(' • ');
        document.getElementById('tx-dice-box').classList.remove('hidden');
        const sum = state.dice[0] + state.dice[1] + state.dice[2];
        document.getElementById('tx-result-text').innerText = sum + ' ĐIỂM - ' + state.result;

        if (!paidThisRound) {
          paidThisRound = true;
          if (state.result === 'TÀI' && myBetTai > 0) currentUser.coins += myBetTai * 2;
          if (state.result === 'XỈU' && myBetXiu > 0) currentUser.coins += myBetXiu * 2;
          updateUI();
        }
      } else {
        if (paidThisRound) {
          paidThisRound = false;
          myBetTai = 0; myBetXiu = 0;
          document.getElementById('tx-my-tai').innerText = '0';
          document.getElementById('tx-my-xiu').innerText = '0';
        }
        document.getElementById('tx-status').innerText = 'Đang nhận cược xu ảo...';
        document.getElementById('tx-dice-box').classList.add('hidden');
        document.getElementById('tx-result-text').innerText = '';
      }
    });

    function spinSlots() {
      if (currentUser.coins < 500000) return alert('Không đủ 500.000 xu ảo để quay!');
      currentUser.coins -= 500000;
      updateUI();
      const syms = ['🧧', '💰', '🏮', '👑', '🌸'];
      const r1 = syms[Math.floor(Math.random() * syms.length)];
      const r2 = syms[Math.floor(Math.random() * syms.length)];
      const r3 = syms[Math.floor(Math.random() * syms.length)];
      document.getElementById('slot-1').innerText = r1;
      document.getElementById('slot-2').innerText = r2;
      document.getElementById('slot-3').innerText = r3;

      if (r1 === r2 && r2 === r3) {
        const win = r1 === '👑' ? 25000000 : 5000000;
        currentUser.coins += win;
        document.getElementById('slot-msg').innerText = '🎉 NỔ HŨ ĐẦU XUÂN! +' + win.toLocaleString('en-US') + ' XU!';
      } else if (r1 === r2 || r2 === r3 || r1 === r3) {
        currentUser.coins += 1000000;
        document.getElementById('slot-msg').innerText = '✨ Trúng cặp lộc xuân! +1.000.000 xu!';
      } else {
        document.getElementById('slot-msg').innerText = 'Chúc bạn may mắn ở lượt quay sau!';
      }
      updateUI();
    }
  </script>
</body>
</html>`;

app.get('/', (req, res) => {
  res.send(HTML_UI);
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log('TM79.WIN Server chạy tại cổng ' + PORT));
