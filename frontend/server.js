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
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #220202;
      color: #fff;
      min-height: 100vh;
      overflow-x: hidden;
      user-select: none;
    }
    .hidden { display: none !important; }

    /* Nền Cung Đình Tết Đa Lớp */
    .imperial-bg {
      position: fixed; inset: 0; z-index: 0;
      background:
        radial-gradient(circle at 50% 15%, rgba(255, 196, 0, 0.25) 0%, transparent 45%),
        radial-gradient(circle at 50% 50%, #990f0f 0%, #520404 55%, #1d0101 100%);
      overflow: hidden;
    }
    /* Họa tiết hoa văn cung đình chìm */
    .imperial-pattern {
      position: absolute; inset: 0; opacity: 0.08;
      background-image: radial-gradient(#facc15 1.5px, transparent 1.5px), radial-gradient(#facc15 1.5px, #220202 1.5px);
      background-size: 40px 40px;
      background-position: 0 0, 20px 20px;
    }
    /* Mái đình & cột vàng trang trí */
    .palace-arch {
      position: absolute; top: 0; left: 50%; transform: translateX(-50%);
      width: 120%; max-width: 1400px; height: 260px;
      border-bottom: 3px solid rgba(250, 204, 21, 0.3);
      border-radius: 0 0 50% 50%;
      background: radial-gradient(ellipse at top, rgba(250, 204, 21, 0.15), transparent 70%);
      pointer-events: none;
    }
    #fireworks-canvas { position: fixed; inset: 0; z-index: 1; pointer-events: none; }

    /* Lồng đèn đung đưa 2 góc */
    @keyframes swing {
      0%, 100% { transform: rotate(-5deg); }
      50% { transform: rotate(5deg); }
    }
    .lantern-wrap {
      position: fixed; top: -5px; z-index: 5; pointer-events: none;
      transform-origin: top center; animation: swing 3.5s ease-in-out infinite;
    }
    .lantern-left { left: 24px; }
    .lantern-right { right: 24px; animation-delay: 1.5s; }
    @media (max-width: 768px) { .lantern-wrap { transform: scale(0.65); } .lantern-left { left: 4px; } .lantern-right { right: 4px; } }

    /* Cành đào & mai 2 bên */
    .branch-left { position: fixed; top: 0; left: 0; width: 260px; z-index: 3; pointer-events: none; opacity: 0.9; }
    .branch-right { position: fixed; top: 0; right: 0; width: 260px; z-index: 3; pointer-events: none; opacity: 0.9; transform: scaleX(-1); }
    @media (max-width: 768px) { .branch-left, .branch-right { width: 140px; opacity: 0.65; } }

    .gold-border {
      border: 2px solid #facc15;
      box-shadow: 0 0 22px rgba(250, 204, 21, 0.4), inset 0 0 12px rgba(250, 204, 21, 0.15);
    }
    .gold-text {
      background: linear-gradient(to bottom, #fffbeb 0%, #fde047 45%, #d97706 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      font-weight: 900;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,0.8));
    }

    /* Overlay & Modals */
    .overlay {
      position: fixed; inset: 0; z-index: 50;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 20px; text-align: center;
      background: radial-gradient(circle at center, rgba(127, 13, 13, 0.88) 0%, rgba(24, 2, 2, 0.96) 100%);
    }
    .modal-bg {
      position: fixed; inset: 0; z-index: 40;
      background: rgba(10, 0, 0, 0.82); backdrop-filter: blur(5px);
      display: flex; align-items: center; justify-content: center; padding: 15px;
    }

    /* Loading */
    .logo-circle {
      width: 180px; height: 180px; border-radius: 50%;
      background: radial-gradient(circle, #b91c1c 0%, #450a0a 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      margin: 18px auto; position: relative;
    }
    .domain-pill {
      background: linear-gradient(to bottom, #ef4444, #991b1b);
      color: #fef08a; font-size: 13px; font-weight: 900; letter-spacing: 1px;
      padding: 5px 18px; border-radius: 999px; border: 2px solid #facc15; margin-top: 6px;
      box-shadow: 0 4px 10px rgba(0,0,0,0.6);
    }
    .progress-wrap {
      width: 100%; max-width: 440px; height: 18px; background: rgba(0,0,0,0.75);
      border-radius: 999px; padding: 3px; margin-top: 16px; overflow: hidden;
    }
    .progress-bar {
      height: 100%; background: linear-gradient(to right, #ca8a04, #fef08a, #facc15);
      border-radius: 999px; transition: width 0.2s;
    }

    /* Auth Box */
    .card-box {
      width: 100%; max-width: 430px;
      background: linear-gradient(to bottom, #881313, #3b0505);
      border-radius: 24px; padding: 30px; text-align: center; position: relative;
    }
    .input-field {
      width: 100%; padding: 14px; border-radius: 14px;
      background: rgba(0,0,0,0.6); border: 2px solid #facc15;
      color: #fff; font-size: 15px; font-weight: 700; text-align: center;
      margin: 18px 0; outline: none;
    }
    .btn-gold {
      width: 100%; padding: 14px; border-radius: 14px; border: 1.5px solid #fef08a; cursor: pointer;
      background: linear-gradient(to bottom, #fde047, #eab308, #b45309);
      color: #3b0505; font-weight: 900; font-size: 15px; letter-spacing: 0.5px;
      box-shadow: 0 5px 18px rgba(234, 179, 8, 0.5);
    }
    .btn-gold:active { transform: scale(0.97); }

    /* Lobby Layout */
    .container {
      max-width: 1180px; margin: 0 auto; padding: 16px;
      min-height: 100vh; display: flex; flex-direction: column; justify-content: space-between;
      position: relative; z-index: 10;
    }
    .topbar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px;
      background: linear-gradient(to right, rgba(69, 10, 10, 0.9), rgba(24, 2, 2, 0.9), rgba(69, 10, 10, 0.9));
      padding: 12px 20px; border-radius: 20px;
    }
    .user-info { display: flex; align-items: center; gap: 12px; }
    .avatar {
      width: 50px; height: 50px; border-radius: 50%;
      background: radial-gradient(circle, #fde047, #b45309);
      display: flex; align-items: center; justify-content: center;
      font-weight: 900; color: #450a0a; border: 2px solid #fffbeb; font-size: 15px;
    }
    .badge-warn { font-size: 10px; background: #dc2626; padding: 2px 8px; border-radius: 6px; margin-left: 6px; border: 1px solid #fca5a5; }
    .badge-ok { font-size: 10px; background: #16a34a; padding: 2px 8px; border-radius: 6px; margin-left: 6px; }
    .btn-free {
      background: linear-gradient(to bottom, #22c55e, #15803d); color: #fff; border: 1px solid #86efac;
      padding: 4px 10px; border-radius: 8px; font-size: 11px; font-weight: 800; cursor: pointer; margin-left: 8px;
    }
    .btn-phone {
      background: linear-gradient(to bottom, #fde047, #d97706); color: #3b0505;
      border: 1.5px solid #fffbeb; padding: 10px 18px; border-radius: 12px; font-weight: 900; font-size: 12px; cursor: pointer;
    }

    /* Main Grid */
    .main-grid {
      display: grid; grid-template-columns: 270px 1fr; gap: 20px; margin: 22px 0;
    }
    @media (max-width: 820px) { .main-grid { grid-template-columns: 1fr; } }

    .banner-left {
      background: linear-gradient(180deg, #991b1b 0%, #450a0a 55%, #140202 100%);
      border-radius: 24px; padding: 24px 16px;
      display: flex; flex-direction: column; align-items: center; justify-content: space-between; text-align: center;
      position: relative; overflow: hidden;
    }
    .num-79 {
      background: rgba(0,0,0,0.75); border: 2px solid #facc15; padding: 8px 22px;
      border-radius: 12px; color: #fde047; font-size: 28px; font-weight: 900; letter-spacing: 5px; margin: 14px 0;
      box-shadow: inset 0 0 10px rgba(250, 204, 21, 0.4);
    }

    /* 4 Game Cards Grid */
    .games-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 18px; }
    @media (max-width: 600px) { .games-grid { grid-template-columns: 1fr; } }

    .game-card {
      background: linear-gradient(145deg, #881313 0%, #3b0505 60%, #170202 100%);
      border-radius: 22px; padding: 20px; cursor: pointer;
      display: flex; flex-direction: column; justify-content: space-between; text-align: center;
      transition: all 0.25s ease; position: relative; overflow: hidden;
    }
    .game-card:hover { transform: translateY(-5px) scale(1.01); box-shadow: 0 0 28px rgba(250, 204, 21, 0.65); }
    .card-top { display: flex; justify-content: space-between; align-items: center; font-size: 11px; font-weight: 800; color: #fde047; }
    .tag-live { background: linear-gradient(to right, #facc15, #f59e0b); color: #3b0505; padding: 3px 10px; border-radius: 999px; font-weight: 900; }
    .game-icon { font-size: 48px; margin: 14px 0 8px; filter: drop-shadow(0 4px 8px rgba(0,0,0,0.7)); }
    .play-bar {
      background: linear-gradient(to right, rgba(0,0,0,0.8), rgba(127, 29, 29, 0.8), rgba(0,0,0,0.8));
      border: 1.5px solid #facc15;
      padding: 10px; border-radius: 12px; font-size: 12px; font-weight: 900; color: #fde047; margin-top: 14px;
    }

    /* Tai Xiu Table */
    .tx-modal { width: 100%; max-width: 700px; background: linear-gradient(to bottom, #881313, #290303); border-radius: 26px; padding: 24px; position: relative; }
    .close-btn {
      position: absolute; top: 14px; right: 14px; width: 34px; height: 34px;
      border-radius: 50%; background: rgba(0,0,0,0.7); color: #facc15; border: 1.5px solid #facc15;
      font-weight: 900; cursor: pointer;
    }
    .tx-board { display: grid; grid-template-columns: 1fr 145px 1fr; gap: 12px; align-items: center; margin: 20px 0; }
    @media (max-width: 600px) { .tx-board { grid-template-columns: 1fr; } }
    .bet-box { background: rgba(0,0,0,0.55); border-radius: 18px; padding: 16px; text-align: center; border: 2px solid #facc15; }
    .bet-box.xiu { border-color: #f87171; }
    .bowl-circle {
      width: 126px; height: 126px; border-radius: 50%; margin: 0 auto;
      background: linear-gradient(to bottom, #fde047, #a16207); padding: 5px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 0 20px rgba(250, 204, 21, 0.5);
    }
    .bowl-inner {
      width: 100%; height: 100%; border-radius: 50%; background: #260202;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .chips-row { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; margin-top: 14px; }
    .chip-btn {
      padding: 8px 15px; border-radius: 10px; background: rgba(0,0,0,0.7);
      border: 1.5px solid #facc15; color: #fde047; font-weight: 800; font-size: 12px; cursor: pointer;
    }
    .chip-btn.active { background: #facc15; color: #450a0a; }

    /* Slots */
    .slots-reels {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px;
      background: rgba(0,0,0,0.7); padding: 16px; border-radius: 18px; margin: 18px 0; font-size: 46px;
    }
    .reel-item { background: #450a0a; padding: 16px 0; border-radius: 12px; border: 1.5px solid rgba(250, 204, 21, 0.5); }
    .footer-note {
      text-align: center; font-size: 11px; color: #fef08a;
      background: rgba(0,0,0,0.6); padding: 10px; border-radius: 12px; border: 1px solid rgba(250, 204, 21, 0.25);
    }
  </style>
</head>
<body>

  <!-- NỀN CUNG ĐÌNH TẾT & PHÁO HOA -->
  <div class="imperial-bg">
    <div class="imperial-pattern"></div>
    <div class="palace-arch"></div>
  </div>
  <canvas id="fireworks-canvas"></canvas>

  <!-- CÀNH MAI / ĐÀO TRANG TRÍ 2 GÓC -->
  <svg class="branch-left" viewBox="0 0 200 200" fill="none">
    <path d="M-10,10 Q70,35 145,110 M55,32 Q95,15 135,28 M85,62 Q115,95 105,140" stroke="#451a03" stroke-width="6" stroke-linecap="round"/>
    <circle cx="145" cy="110" r="10" fill="#facc15"/><circle cx="145" cy="110" r="4" fill="#b45309"/>
    <circle cx="135" cy="28" r="9" fill="#fde047"/><circle cx="135" cy="28" r="3.5" fill="#b45309"/>
    <circle cx="105" cy="140" r="11" fill="#facc15"/><circle cx="105" cy="140" r="4" fill="#b45309"/>
    <circle cx="95" cy="68" r="8" fill="#fef08a"/><circle cx="60" cy="34" r="9" fill="#facc15"/>
  </svg>
  <svg class="branch-right" viewBox="0 0 200 200" fill="none">
    <path d="M-10,10 Q70,35 145,110 M55,32 Q95,15 135,28 M85,62 Q115,95 105,140" stroke="#451a03" stroke-width="6" stroke-linecap="round"/>
    <circle cx="145" cy="110" r="10" fill="#facc15"/><circle cx="145" cy="110" r="4" fill="#b45309"/>
    <circle cx="135" cy="28" r="9" fill="#fde047"/><circle cx="135" cy="28" r="3.5" fill="#b45309"/>
    <circle cx="105" cy="140" r="11" fill="#facc15"/><circle cx="105" cy="140" r="4" fill="#b45309"/>
    <circle cx="95" cy="68" r="8" fill="#fef08a"/><circle cx="60" cy="34" r="9" fill="#facc15"/>
  </svg>

  <!-- LỒNG ĐÈN ĐỎ VÀNG -->
  <div class="lantern-wrap lantern-left">
    <svg width="64" height="110" viewBox="0 0 64 110">
      <line x1="32" y1="0" x2="32" y2="20" stroke="#facc15" stroke-width="3"/>
      <rect x="20" y="18" width="24" height="6" rx="2" fill="#facc15"/>
      <ellipse cx="32" cy="52" rx="24" ry="30" fill="#dc2626" stroke="#facc15" stroke-width="2.5"/>
      <ellipse cx="32" cy="52" rx="12" ry="30" fill="none" stroke="#facc15" stroke-width="1.2"/>
      <text x="32" y="57" text-anchor="middle" fill="#fde047" font-size="14" font-weight="bold">TẾT</text>
      <rect x="20" y="80" width="24" height="6" rx="2" fill="#facc15"/>
      <line x1="26" y1="86" x2="26" y2="106" stroke="#facc15" stroke-width="2"/>
      <line x1="32" y1="86" x2="32" y2="110" stroke="#ef4444" stroke-width="2.5"/>
      <line x1="38" y1="86" x2="38" y2="106" stroke="#facc15" stroke-width="2"/>
    </svg>
  </div>
  <div class="lantern-wrap lantern-right">
    <svg width="64" height="110" viewBox="0 0 64 110">
      <line x1="32" y1="0" x2="32" y2="20" stroke="#facc15" stroke-width="3"/>
      <rect x="20" y="18" width="24" height="6" rx="2" fill="#facc15"/>
      <ellipse cx="32" cy="52" rx="24" ry="30" fill="#dc2626" stroke="#facc15" stroke-width="2.5"/>
      <ellipse cx="32" cy="52" rx="12" ry="30" fill="none" stroke="#facc15" stroke-width="1.2"/>
      <text x="32" y="57" text-anchor="middle" fill="#fde047" font-size="14" font-weight="bold">LỘC</text>
      <rect x="20" y="80" width="24" height="6" rx="2" fill="#facc15"/>
      <line x1="26" y1="86" x2="26" y2="106" stroke="#facc15" stroke-width="2"/>
      <line x1="32" y1="86" x2="32" y2="110" stroke="#ef4444" stroke-width="2.5"/>
      <line x1="38" y1="86" x2="38" y2="106" stroke="#facc15" stroke-width="2"/>
    </svg>
  </div>

  <!-- 1. LOADING -->
  <div id="screen-loading" class="overlay">
    <div style="font-size:13px; color:#fde047; letter-spacing:3px; font-weight:800;">✨ CHÀO XUÂN MỚI • GIẢI TRÍ 18+ ✨</div>
    <div class="logo-circle gold-border">
      <div style="font-size:40px;">👑</div>
      <div class="gold-text" style="font-size:42px;">TM79</div>
      <div class="domain-pill">TM79.WIN</div>
    </div>
    <p style="font-size:14px; color:#fef08a; font-weight:600;">TM79 là game xu giải trí không thể rút tiền hay đổi thưởng.</p>
    <div class="progress-wrap gold-border">
      <div id="load-bar" class="progress-bar" style="width:15%"></div>
    </div>
    <p id="load-text" style="font-size:12px; color:#facc15; margin-top:10px; font-weight:700;">Đang kết nối đến máy chủ ... 15%</p>
  </div>

  <!-- 2. AUTH -->
  <div id="screen-auth" class="modal-bg hidden">
    <div class="card-box gold-border">
      <div style="font-size:34px; margin-bottom:4px;">🧧👑🧧</div>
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
            <b id="ui-username" style="color:#fde047; font-size:15px;">Player</b>
            <span id="ui-phone-badge" class="badge-warn">Chưa liên kết SĐT (Khóa sau 24h)</span>
          </div>
          <div style="margin-top:4px;">
            <span style="color:#facc15; font-weight:900; font-size:19px;">🪙 <span id="ui-coins">10,000,000</span></span>
            <button onclick="claimFreeCoins()" class="btn-free">+ Nhận Xu Free</button>
          </div>
        </div>
      </div>

      <div style="text-align:center;">
        <div class="gold-text" style="font-size:30px; letter-spacing:3px;">👑 TM79</div>
        <div style="font-size:11px; color:#fef08a; font-weight:600;">Cổng Game Giải Trí Xu Ảo • Không Đổi Thưởng</div>
      </div>

      <button onclick="openPhoneModal()" class="btn-phone">📱 Liên Kết SĐT</button>
    </header>

    <main class="main-grid">
      <div class="banner-left gold-border">
        <div>
          <div style="font-size:36px;">👑</div>
          <div class="gold-text" style="font-size:36px;">TM79</div>
          <div class="num-79">7 • 9</div>
        </div>
        <div>
          <div style="font-size:11px; color:#fef08a; font-weight:700;">WEBSITE CHÍNH CHỦ</div>
          <div class="domain-pill" style="font-size:15px; padding:7px 22px; margin-top:6px;">TM79.WIN</div>
        </div>
        <div style="font-size:11px; color:#fde047;">🧧 Lộc Xuân Xu Ảo 100% 🧧</div>
      </div>

      <div class="games-grid">
        <div onclick="openGame('taixiu')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live">LIVE 24/24</span>
            <span>Phiên #<span id="lobby-session">1001</span></span>
          </div>
          <div>
            <div class="game-icon">🎲🎲🎲</div>
            <h3 class="gold-text" style="font-size:22px;">TÀI XỈU TẾT</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">Đồng bộ thời gian thực toàn cầu</p>
          </div>
          <div class="play-bar">VÀO BÀN CHƠI NGAY</div>
        </div>

        <div onclick="openGame('slots')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live" style="background:#dc2626; color:#fef08a; border:1px solid #facc15;">NỔ HŨ TẾT</span>
            <span>Hũ: 88,888,888</span>
          </div>
          <div>
            <div class="game-icon">🧧🏮💰</div>
            <h3 class="gold-text" style="font-size:22px;">QUAY HŨ THẦN TÀI</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">Quay nhận lộc đầu xuân bằng xu ảo</p>
          </div>
          <div class="play-bar">QUAY HŨ NGAY</div>
        </div>

        <div onclick="alert('Sảnh Xóc Đĩa Hoàng Gia đang chuẩn bị mở bàn!')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live">HOT XUÂN</span>
            <span>Bàn VIP</span>
          </div>
          <div>
            <div class="game-icon">🥣🔴⚪</div>
            <h3 class="gold-text" style="font-size:22px;">XÓC ĐĨA HOÀNG GIA</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">Chẵn Lẻ Tứ Tử giải trí xu ảo</p>
          </div>
          <div class="play-bar" style="opacity:0.8;">SẮP RA MẮT</div>
        </div>

        <div onclick="alert('Sảnh Bầu Cua Xuân đang chuẩn bị mở bàn!')" class="game-card gold-border">
          <div class="card-top">
            <span class="tag-live" style="background:#16a34a; color:#fff;">DÂN GIAN</span>
            <span>Tết 2027</span>
          </div>
          <div>
            <div class="game-icon">🦀🐟🐓</div>
            <h3 class="gold-text" style="font-size:22px;">BẦU CUA TẾT</h3>
            <p style="font-size:12px; color:#fef08a; margin-top:4px;">6 linh vật may mắn đầu năm</p>
          </div>
          <div class="play-bar" style="opacity:0.8;">SẮP RA MẮT</div>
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
    // Hiệu ứng Pháo Hoa & Cánh Hoa Mai Rơi bằng Canvas 60fps
    const canvas = document.getElementById('fireworks-canvas');
    const ctx = canvas.getContext('2d');
    let W = canvas.width = window.innerWidth;
    let H = canvas.height = window.innerHeight;
    window.addEventListener('resize', () => { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; });

    const particles = [];
    const petals = Array.from({ length: 28 }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: 4 + Math.random() * 4, speedY: 1 + Math.random() * 1.5,
      speedX: -0.5 + Math.random(), color: Math.random() > 0.4 ? '#facc15' : '#fda4af'
    }));

    function spawnFirework() {
      const cx = W * (0.15 + Math.random() * 0.7);
      const cy = H * (0.1 + Math.random() * 0.4);
      const colors = ['#fde047', '#facc15', '#fb923c', '#fef08a', '#f87171'];
      const col = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 36; i++) {
        const angle = (Math.PI * 2 * i) / 36;
        const speed = 1.5 + Math.random() * 3.5;
        particles.push({ x: cx, y: cy, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, alpha: 1, color: col });
      }
    }
    setInterval(spawnFirework, 1600);
    spawnFirework();

    function animateCanvas() {
      ctx.clearRect(0, 0, W, H);
      // Vẽ cánh hoa rơi
      petals.forEach(p => {
        p.y += p.speedY; p.x += p.speedX;
        if (p.y > H) { p.y = -10; p.x = Math.random() * W; }
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.r, p.r * 0.6, p.y * 0.02, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      });
      // Vẽ pháo hoa
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.x += pt.vx; pt.y += pt.vy; pt.vy += 0.04; pt.alpha -= 0.018;
        if (pt.alpha <= 0) { particles.splice(i, 1); continue; }
        ctx.globalAlpha = pt.alpha;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = pt.color;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      requestAnimationFrame(animateCanvas);
    }
    animateCanvas();

    // Logic Kết Nối & Game
    const socket = io();
    let currentUser = { username: "Khách", coins: 10000000, phoneLinked: false };
    let selectedChip = 1000000;
    let myBetTai = 0, myBetXiu = 0;
    let currentPhase = 'BETTING';
    let paidThisRound = false;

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
