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
  <script src="/socket.io/socket.io.js"></script>
  <style>
    @import url('https://googleapis.com');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Montserrat', sans-serif;
      background: radial-gradient(circle at top, #8f0b0b 0%, #420404 55%, #160101 100%);
      color: #fff;
      min-height: 100vh;
      overflow-x: hidden;
      user-select: none;
    }
    .hidden { display: none !important; }
    .gold-border { border: 2px solid #facc15; box-shadow: 0 0 20px rgba(250, 204, 21, 0.35); }
    .gold-text {
      background: linear-gradient(to bottom, #fef08a, #eab308, #ca8a04);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      font-weight: 900;
    }
    @keyframes fall {
      0% { transform: translateY(-10vh) rotate(0deg); opacity: 1; }
      100% { transform: translateY(110vh) rotate(360deg); opacity: 0.2; }
    }
    .petal { position: fixed; top: -10%; pointer-events: none; z-index: 1; animation: fall linear infinite; font-size: 20px; }

    /* Overlay & Modals */
    .overlay {
      position: fixed; inset: 0; z-index: 50;
      background: radial-gradient(circle at top, #8f0b0b 0%, #3a0303 60%, #140101 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 20px; text-align: center;
    }
    .modal-bg {
      position: fixed; inset: 0; z-index: 40;
      background: rgba(0, 0, 0, 0.85); backdrop-filter: blur(4px);
      display: flex; align-items: center; justify-content: center; padding: 15px;
    }

    /* Loading */
    .logo-circle {
      width: 160px; height: 160px; border-radius: 50%;
      background: linear-gradient(to bottom, #991b1b, #450a0a);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      margin: 20px auto;
    }
    .domain-pill {
      background: #dc2626; color: #fef08a; font-size: 12px; font-weight: 800;
      padding: 4px 14px; border-radius: 999px; border: 1.5px solid #facc15; margin-top: 6px;
    }
    .progress-wrap {
      width: 100%; max-width: 400px; height: 16px; background: rgba(0,0,0,0.6);
      border-radius: 999px; padding: 2px; margin-top: 15px; overflow: hidden;
    }
    .progress-bar {
      height: 100%; background: linear-gradient(to right, #eab308, #fef08a, #eab308);
      border-radius: 999px; transition: width 0.2s;
    }

    /* Auth Box */
    .card-box {
      width: 100%; max-width: 420px;
      background: linear-gradient(to bottom, #7f1d1d, #3b0707);
      border-radius: 24px; padding: 28px; text-align: center; position: relative;
    }
    .input-field {
      width: 100%; padding: 14px; border-radius: 12px;
      background: rgba(0,0,0,0.5); border: 1.5px solid #eab308;
      color: #fff; font-size: 15px; font-weight: 700; text-align: center;
      margin: 18px 0; outline: none;
    }
    .btn-gold {
      width: 100%; padding: 14px; border-radius: 12px; border: none; cursor: pointer;
      background: linear-gradient(to right, #facc15, #d97706);
      color: #450a0a; font-weight: 900; font-size: 15px; letter-spacing: 0.5px;
      box-shadow: 0 4px 15px rgba(234, 179, 8, 0.4);
    }
    .btn-gold:active { transform: scale(0.97); }

    /* Lobby Layout */
    .container {
      max-width: 1100px; margin: 0 auto; padding: 16px;
      min-height: 100vh; display: flex; flex-direction: column; justify-content: space-between;
      position: relative; z-index: 10;
    }
    .topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      background: rgba(0, 0, 0, 0.55); padding: 12px 18px; border-radius: 20px;
    }
    .user-info { display: flex; align-items: center; gap: 12px; }
    .avatar {
      width: 48px; height: 48px; border-radius: 50%;
      background: linear-gradient(45deg, #facc15, #dc2626);
      display: flex; align-items: center; justify-content: center;
      font-weight: 900; color: #fef08a; border: 2px solid #facc15;
    }
    .badge-warn { font-size: 10px; background: #dc2626; padding: 2px 8px; border-radius: 6px; margin-left: 6px; }
    .badge-ok { font-size: 10px; background: #16a34a; padding: 2px 8px; border-radius: 6px; margin-left: 6px; }
    .btn-free {
      background: #16a34a; color: #fff; border: none; padding: 4px 10px;
      border-radius: 6px; font-size: 11px; font-weight: 700; cursor: pointer; margin-left: 8px;
    }
    .btn-phone {
      background: linear-gradient(to bottom, #facc15, #d97706); color: #450a0a;
      border: none; padding: 10px 16px; border-radius: 12px; font-weight: 800; font-size: 12px; cursor: pointer;
    }

    /* Main Grid */
    .main-grid {
      display: grid; grid-template-columns: 260px 1fr; gap: 18px; margin: 24px 0;
    }
    @media (max-width: 768px) { .main-grid { grid-template-columns: 1fr; } }

    .banner-left {
      background: linear-gradient(to bottom, #991b1b, #450a0a, #090101);
      border-radius: 22px; padding: 24px 16px;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center;
    }
    .num-79 {
      background: rgba(0,0,0,0.7); border: 1.5px solid #facc15; padding: 6px 18px;
      border-radius: 10px; color: #facc15; font-size: 24px; font-weight: 900; letter-spacing: 4px; margin: 12px 0;
    }
    .games-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
    @media (max-width: 600px) { .games-grid { grid-template-columns: 1fr; } }

    .game-card {
      background: linear-gradient(135deg, #7f1d1d 0%, #1c0303 100%);
      border-radius: 22px; padding: 22px; cursor: pointer;
      display: flex; flex-direction: column; justify-content: space-between; text-align: center;
      transition: transform 0.2s;
    }
    .game-card:hover { transform: translateY(-4px); }
    .card-top { display: flex; justify-content: space-between; font-size: 11px; font-weight: 800; color: #fde047; }
    .tag-live { background: #facc15; color: #450a0a; padding: 3px 10px; border-radius: 999px; }
    .game-icon { font-size: 52px; margin: 18px 0 10px; }
    .play-bar {
      background: rgba(0,0,0,0.65); border: 1px solid rgba(250, 204, 21, 0.5);
      padding: 10px; border-radius: 12px; font-size: 12px; font-weight: 800; color: #facc15; margin-top: 16px;
    }

    /* Tai Xiu Table */
    .tx-modal { width: 100%; max-width: 680px; background: linear-gradient(to bottom, #7f1d1d, #2b0404); border-radius: 26px; padding: 24px; position: relative; }
    .close-btn {
      position: absolute; top: 14px; right: 14px; width: 32px; height: 32px;
      border-radius: 50%; background: rgba(0,0,0,0.6); color: #facc15; border: 1px solid #facc15;
      font-weight: 900; cursor: pointer;
    }
    .tx-board { display: grid; grid-template-columns: 1fr 140px 1fr; gap: 12px; align-items: center; margin: 20px 0; }
    @media (max-width: 600px) { .tx-board { grid-template-columns: 1fr; } }
    .bet-box { background: rgba(0,0,0,0.5); border-radius: 18px; padding: 16px; text-align: center; border: 2px solid #facc15; }
    .bet-box.xiu { border-color: #f87171; }
    .bowl-circle {
      width: 120px; height: 120px; border-radius: 50%; margin: 0 auto;
      background: linear-gradient(to bottom, #facc15, #a16207); padding: 4px;
      display: flex; align-items: center; justify-content: center;
    }
    .bowl-inner {
      width: 100%; height: 100%; border-radius: 50%; background: #2b0404;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .chips-row { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
    .chip-btn {
      padding: 8px 14px; border-radius: 10px; background: rgba(0,0,0,0.65);
      border: 1.5px solid #facc15; color: #fde047; font-weight: 800; font-size: 12px; cursor: pointer;
    }
    .chip-btn.active { background: #facc15; color: #450a0a; }

    /* Slots */
    .slots-reels {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
      background: rgba(0,0,0,0.65); padding: 16px; border-radius: 18px; margin: 18px 0; font-size: 46px;
    }
    .reel-item { background: #3b0707; padding: 16px 0; border-radius: 12px; border: 1px solid rgba(250, 204, 21, 0.4); }
    .footer-note {
      text-align: center; font-size: 11px; color: #fde047; opacity: 0.85;
      background: rgba(0,0,0,0.45); padding: 10px; border-radius: 12px;
    }
  </style>
</head>
<body>
  <div id="petals-container"></div>

  <!-- 1. LOADING -->
  <div id="screen-loading" class="overlay">
    <div style="font-size:12px; color:#fde047; letter-spacing:2px; font-weight:700;">CHÀO XUÂN MỚI • GIẢI TRÍ 18+</div>
    <div class="logo-circle gold-border">
      <div style="font-size:36px;">👑</div>
      <div class="gold-text" style="font-size:38px;">TM79</div>
      <div class="domain-pill">TM79.WIN</div>
    </div>
    <p style="font-size:13px; color:#fef08a;">TM79 là game xu giải trí không thể rút tiền hay đổi thưởng.</p>
    <div class="progress-wrap gold-border">
      <div id="load-bar" class="progress-bar" style="width:15%"></div>
    </div>
    <p id="load-text" style="font-size:12px; color:#facc15; margin-top:8px;">Đang kết nối đến máy chủ ... 15%</p>
  </div>

  <!-- 2. AUTH -->
  <div id="screen-auth" class="modal-bg hidden">
    <div class="card-box gold-border">
      <h2 class="gold-text" style="font-size:24px; margin-bottom:6px;">CHÀO MỪNG ĐẾN TM79.WIN</h2>
      <p style="font-size:12px; color:#fef08a;">Tặng ngay <b style="color:#facc15;">10.000.000 Xu Ảo</b> cho tân thủ trải nghiệm</p>
      <input id="input-username" class="input-field" type="text" placeholder="Nhập tên nhân vật của bạn..." />
      <button onclick="registerUser()" class="btn-gold">VÀO SẢNH NHẬN 10 TRIỆU XU</button>
    </div>
  </div>

  <!-- 3. LOBBY -->
  <div id="screen-lobby" class="container hidden">
    <header class="topbar gold-border">
      <div class="user-info">
        <div class="avatar">VIP</div>
        <div>
          <div>
            <b id="ui-username" style="color:#fde047;">Player</b>
            <span id="ui-phone-badge" class="badge-warn">Chưa liên kết SĐT (Khóa sau 24h)</span>
          </div>
          <div style="margin-top:4px;">
            <span style="color:#facc15; font-weight:900; font-size:18px;">🪙 <span id="ui-coins">10,000,000</span></span>
            <button onclick="claimFreeCoins()" class="btn-free">+ Nhận Xu Free</button>
          </div>
        </div>
      </div>

      <div style="text-align:center;">
        <div class="gold-text" style="font-size:28px; letter-spacing:3px;">👑 TM79</div>
        <div style="font-size:11px; color:#fef08a;">Cổng Game Giải Trí Xu Ảo • Không Đổi Thưởng</div>
      </div>

      <button onclick="openPhoneModal()" class="btn-phone">📱 Liên Kết SĐT</button>
    </header>

    <main class="main-grid">
      <div class="banner-left gold-border">
        <div>
          <div style="font-size:32px;">👑</div>
          <div class="gold-text" style="font-size:32px;">TM79</div>
          <div class="num-79">7 • 9</div>
        </div>
        <div>
          <div style="font-size:11px; color:#fef08a;">WEBSITE CHÍNH CHỦ</div>
          <div class="domain-pill" style="font-size:14px; padding:6px 18px; margin-top:6px;">TM79.WIN</div>
        </div>
        <div style="font-size:10px; color:#fde047;">Xu ảo giải trí miễn phí 100%</div>
      </div>

      <div class="games-grid">
        <div onclick="openGame('taixiu')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live">LIVE 24/24</span>
            <span>Phiên #<span id="lobby-session">1001</span></span>
          </div>
          <div>
            <div class="game-icon">🎲🎲🎲</div>
            <h3 class="gold-text" style="font-size:24px;">TÀI XỈU TẾT</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">Đồng bộ thời gian thực toàn cầu</p>
          </div>
          <div class="play-bar">BẤM ĐỂ VÀO BÀN CHƠI NGAY</div>
        </div>

        <div onclick="openGame('slots')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live" style="background:#dc2626; color:#fef08a;">NỔ HŨ TẾT</span>
            <span>Hũ: 88,888,888</span>
          </div>
          <div>
            <div class="game-icon">🧧🏮💰</div>
            <h3 class="gold-text" style="font-size:24px;">QUAY HŨ THẦN TÀI</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">Quay nhận lộc đầu xuân bằng xu ảo</p>
          </div>
          <div class="play-bar">BẤM ĐỂ QUAY HŨ NGAY</div>
        </div>
      </div>
    </main>

    <footer class="footer-note">
      TM79.WIN là cổng game mô phỏng giải trí bằng xu ảo miễn phí. Tuyệt đối không quy đổi tiền mặt, thẻ cào hay hiện vật.
    </footer>
  </div>

  <!-- MODAL TÀI XỈU -->
  <div id="modal-taixiu" class="modal-bg hidden">
    <div class="tx-modal gold-border">
      <button onclick="closeGames()" class="close-btn">✕</button>
      <div style="text-align:center;">
        <h3 class="gold-text" style="font-size:24px;">TÀI XỈU TẾT • PHIÊN #<span id="tx-session">1001</span></h3>
        <p id="tx-status" style="font-size:12px; color:#fde047; margin-top:4px;">Đang nhận cược xu ảo...</p>
      </div>

      <div class="tx-board">
        <div class="bet-box">
          <div style="font-size:28px; font-weight:900; color:#facc15;">TÀI</div>
          <div style="font-size:11px; color:#d1d5db; margin-bottom:8px;">(11 - 17 điểm)</div>
          <div style="font-size:12px; color:#fef08a; margin-bottom:4px;">Tổng: <b id="tx-total-tai">0</b></div>
          <div style="font-size:12px; color:#4ade80; margin-bottom:10px;">Bạn đặt: <b id="tx-my-tai">0</b></div>
          <button onclick="placeBet('TAI')" class="btn-gold" style="padding:10px;">ĐẶT TÀI</button>
        </div>

        <div style="text-align:center;">
          <div class="bowl-circle">
            <div class="bowl-inner">
              <span id="tx-timer" style="font-size:36px; font-weight:900;">35</span>
              <div id="tx-dice-box" class="hidden" style="font-size:16px; font-weight:900; color:#facc15; margin-top:4px;">6 • 6 • 6</div>
            </div>
          </div>
          <div id="tx-result-text" style="margin-top:8px; font-weight:900; color:#fde047; font-size:13px; height:18px;"></div>
        </div>

        <div class="bet-box xiu">
          <div style="font-size:28px; font-weight:900; color:#f87171;">XỈU</div>
          <div style="font-size:11px; color:#d1d5db; margin-bottom:8px;">(4 - 10 điểm)</div>
          <div style="font-size:12px; color:#fef08a; margin-bottom:4px;">Tổng: <b id="tx-total-xiu">0</b></div>
          <div style="font-size:12px; color:#4ade80; margin-bottom:10px;">Bạn đặt: <b id="tx-my-xiu">0</b></div>
          <button onclick="placeBet('XIU')" class="btn-gold" style="padding:10px; background:#ef4444; color:#fff;">ĐẶT XỈU</button>
        </div>
      </div>

      <div class="chips-row">
        <button onclick="setChip(100000, this)" class="chip-btn">100K</button>
        <button onclick="setChip(500000, this)" class="chip-btn">500K</button>
        <button onclick="setChip(1000000, this)" class="chip-btn active">1M</button>
        <button onclick="setChip(5000000, this)" class="chip-btn">5M</button>
      </div>
      <div style="text-align:center; font-size:12px; color:#fef08a; margin-top:12px;">
        Lịch sử phiên gần nhất: <span id="tx-history" style="letter-spacing:3px;">🔴🔵🔴🔴🔵</span>
      </div>
    </div>
  </div>

  <!-- MODAL QUAY HŨ -->
  <div id="modal-slots" class="modal-bg hidden">
    <div class="card-box gold-border">
      <button onclick="closeGames()" class="close-btn">✕</button>
      <h3 class="gold-text" style="font-size:24px;">QUAY HŨ THẦN TÀI</h3>
      <p style="font-size:12px; color:#fef08a; margin-top:4px;">Mức quay: 500.000 xu ảo / lượt</p>
      <div class="slots-reels gold-border">
        <div id="slot-1" class="reel-item">🧧</div>
        <div id="slot-2" class="reel-item">💰</div>
        <div id="slot-3" class="reel-item">🏮</div>
      </div>
      <p id="slot-msg" style="font-size:13px; font-weight:700; color:#fde047; height:22px; margin-bottom:14px;">Bấm QUAY để thử vận may đầu năm!</p>
      <button onclick="spinSlots()" class="btn-gold">QUAY HŨ NGAY (500K)</button>
    </div>
  </div>

  <!-- MODAL SĐT -->
  <div id="modal-phone" class="modal-bg hidden">
    <div class="card-box gold-border" style="max-width:360px;">
      <button onclick="closePhoneModal()" class="close-btn">✕</button>
      <h3 class="gold-text" style="font-size:20px; margin-bottom:8px;">LIÊN KẾT SỐ ĐIỆN THOẠI</h3>
      <p style="font-size:12px; color:#fef08a; margin-bottom:14px;">Bảo vệ tài khoản vĩnh viễn, không bị khóa tự động sau 24 giờ.</p>
      <div style="display:flex; gap:8px; margin-bottom:14px;">
        <select id="phone-code" style="background:rgba(0,0,0,0.6); border:1.5px solid #facc15; border-radius:10px; padding:10px; color:#fde047; font-weight:700;">
          <option value="+84">+84 (VN)</option>
          <option value="+1">+1 (US)</option>
          <option value="+81">+81 (JP)</option>
          <option value="+82">+82 (KR)</option>
        </select>
        <input id="phone-number" type="tel" placeholder="Nhập số điện thoại..." style="width:100%; background:rgba(0,0,0,0.6); border:1.5px solid #facc15; border-radius:10px; padding:10px; color:#fff; outline:none;" />
      </div>
      <button onclick="submitPhone()" class="btn-gold" style="padding:12px;">XÁC NHẬN LIÊN KẾT</button>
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
      el.className = 'petal';
      el.innerText = icons[i % icons.length];
      el.style.left = Math.random() * 100 + 'vw';
      el.style.animationDuration = (6 + Math.random() * 6) + 's';
      el.style.animationDelay = Math.random() * 5 + 's';
      petalsBox.appendChild(el);
    }

    let progress = 15;
    const loadInterval = setInterval(() => {
      progress += 20;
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
    }, 200);

    function updateUI() {
      document.getElementById('ui-username').innerText = currentUser.username;
      document.getElementById('ui-coins').innerText = currentUser.coins.toLocaleString('en-US');
      if (currentUser.phoneLinked) {
        const badge = document.getElementById('ui-phone-badge');
        badge.innerText = 'Đã bảo vệ SĐT ✓';
        badge.className = 'badge-ok';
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

    function setChip(val, btn) {
      selectedChip = val;
      document.querySelectorAll('.chip-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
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
