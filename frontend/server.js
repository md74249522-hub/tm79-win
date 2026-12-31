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
  totalTai: 1451615714,
  totalXiu: 1905443367,
  dice: [6, 6, 6],
  result: 'TÀI',
  history: ['⚪', '⚫', '⚪', '⚪', '⚫', '⚪', '⚫', '⚪', '⚪']
};

setInterval(() => {
  gameState.timeLeft -= 1;

  if (gameState.phase === 'BETTING' && gameState.timeLeft > 2) {
    gameState.totalTai += Math.floor(Math.random() * 1500000);
    gameState.totalXiu += Math.floor(Math.random() * 1500000);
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
    gameState.history.push(sum >= 11 ? '⚫' : '⚪');
    if (gameState.history.length > 9) gameState.history.shift();
  } else if (gameState.timeLeft <= 0 && gameState.phase === 'RESULT') {
    gameState.sessionId += 1;
    gameState.phase = 'BETTING';
    gameState.timeLeft = 35;
    gameState.totalTai = 850000000 + Math.floor(Math.random() * 500000000);
    gameState.totalXiu = 850000000 + Math.floor(Math.random() * 500000000);
  }

  io.emit('game_tick', gameState);
}, 1000);

const HTML_UI = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>TM79.WIN - Cổng Game Giải Trí Xu Ảo</title>
  <script src="/socket.io/socket.io.js"></script>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Segoe UI', Roboto, Arial, sans-serif;
      background: #1a0303;
      color: #fff;
      height: 100vh;
      overflow: hidden;
      user-select: none;
    }
    .hidden { display: none !important; }

    /* Nền Đỏ Hoàng Gia & Hoa Văn Tết */
    .bg-stage {
      position: fixed; inset: 0; z-index: 0;
      background:
        radial-gradient(circle at 50% 0%, rgba(255, 200, 0, 0.28) 0%, transparent 50%),
        radial-gradient(circle at 50% 50%, #7a0909 0%, #360303 65%, #120101 100%);
    }
    #fx-canvas { position: fixed; inset: 0; z-index: 1; pointer-events: none; }

    /* Chữ Vàng Kim Khối 3D */
    .gold-3d {
      background: linear-gradient(180deg, #fffbeb 0%, #fde047 40%, #eab308 75%, #a16207 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      font-weight: 900;
      filter: drop-shadow(0 2px 3px rgba(0,0,0,0.95));
    }

    /* 1. LOADING SCREEN */
    .overlay {
      position: fixed; inset: 0; z-index: 50;
      background: radial-gradient(circle at center, #7f0909 0%, #1a0101 100%);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      padding: 20px; text-align: center;
    }
    .load-logo {
      width: 170px; height: 170px; border-radius: 50%;
      border: 3px solid #facc15;
      background: radial-gradient(circle, #991b1b, #3b0505);
      box-shadow: 0 0 30px rgba(250, 204, 21, 0.5);
      display: flex; flex-direction: column; align-items: center; justify-content: center;
      margin-bottom: 16px;
    }
    .progress-box {
      width: 100%; max-width: 420px; height: 16px; background: #000;
      border: 2px solid #facc15; border-radius: 999px; padding: 2px; margin-top: 14px;
    }
    .progress-fill {
      height: 100%; background: linear-gradient(90deg, #ca8a04, #fef08a, #facc15);
      border-radius: 999px; transition: width 0.2s;
    }

    /* 2. AUTH MODAL */
    .modal-bg {
      position: fixed; inset: 0; z-index: 45;
      background: rgba(0,0,0,0.85); backdrop-filter: blur(4px);
      display: flex; align-items: center; justify-content: center; padding: 15px;
    }
    .auth-card {
      width: 100%; max-width: 400px;
      background: linear-gradient(180deg, #7f1d1d, #2b0404);
      border: 2px solid #facc15; border-radius: 20px; padding: 26px; text-align: center;
      box-shadow: 0 0 25px rgba(250, 204, 21, 0.4);
    }
    .auth-input {
      width: 100%; padding: 12px; margin: 16px 0; border-radius: 10px;
      background: rgba(0,0,0,0.65); border: 1.5px solid #facc15;
      color: #fff; font-weight: 700; text-align: center; font-size: 15px; outline: none;
    }
    .btn-gold {
      width: 100%; padding: 12px; border-radius: 10px; border: 1.5px solid #fef08a;
      background: linear-gradient(180deg, #fde047, #d97706);
      color: #3b0505; font-weight: 900; font-size: 14px; cursor: pointer;
    }

    /* 3. LOBBY LAYOUT CHUẨN 100% MẪU */
    .lobby-wrap {
      position: relative; z-index: 10;
      height: 100vh; display: flex; flex-direction: column; justify-content: space-between;
    }

    /* TOP BAR */
    .top-header {
      height: 54px;
      background: linear-gradient(180deg, #3b0505 0%, #1a0202 100%);
      border-bottom: 2px solid #ca8a04;
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 14px; position: relative;
    }
    .ticker-box {
      width: 34%; overflow: hidden; white-space: nowrap; font-size: 12px; color: #fde047;
    }
    .ticker-move { display: inline-block; animation: marquee 18s linear infinite; }
    @keyframes marquee { 0% { transform: translateX(100%); } 100% { transform: translateX(-100%); } }

    .center-crest {
      position: absolute; left: 50%; top: 0; transform: translateX(-50%);
      background: linear-gradient(180deg, #7f1d1d 0%, #2b0404 100%);
      border: 2px solid #facc15; border-top: none;
      border-radius: 0 0 24px 24px;
      padding: 4px 26px 8px; text-align: center;
      box-shadow: 0 4px 15px rgba(0,0,0,0.8);
    }
    .right-status {
      display: flex; align-items: center; gap: 10px; font-size: 12px;
    }
    .link-pill {
      background: linear-gradient(180deg, #eab308, #a16207);
      color: #2b0404; font-weight: 900; padding: 5px 12px; border-radius: 999px;
      border: 1px solid #fef08a; cursor: pointer; font-size: 11px;
    }

    /* CATEGORY TABS ROW */
    .tabs-bar {
      display: flex; align-items: center; justify-content: space-between;
      padding: 8px 18px; gap: 8px;
    }
    .badge-18 {
      background: #dc2626; border: 1.5px solid #fff; color: #fff;
      font-weight: 900; font-size: 11px; padding: 3px 6px; border-radius: 6px;
    }
    .tabs-center {
      display: flex; align-items: center; gap: 10px; flex-wrap: wrap; justify-content: center;
    }
    .tab-btn {
      background: linear-gradient(180deg, #450a0a, #1c0303);
      border: 1.5px solid #ca8a04; color: #fde047;
      padding: 6px 18px; border-radius: 999px;
      font-size: 12px; font-weight: 800; cursor: pointer;
      box-shadow: inset 0 0 8px rgba(234, 179, 8, 0.3);
    }
    .tab-btn.active {
      background: linear-gradient(180deg, #fde047, #b45309);
      color: #2b0404; border-color: #fffbeb;
    }
    .top-icons { display: flex; align-items: center; gap: 10px; }
    .icon-badge {
      background: linear-gradient(180deg, #991b1b, #450a0a);
      border: 1.5px solid #facc15; border-radius: 10px;
      padding: 4px 10px; text-align: center; font-size: 10px; font-weight: 800; cursor: pointer;
    }

    /* 5 VERTICAL GAME CARDS ROW (CHUẨN TỶ LỆ ẢNH MẪU) */
    .cards-stage {
      flex: 1; display: grid; grid-template-columns: repeat(5, 1fr);
      gap: 12px; padding: 4px 18px 10px; align-items: stretch;
      max-height: calc(100vh - 175px);
    }
    @media (max-width: 900px) {
      .cards-stage { grid-template-columns: repeat(2, 1fr); overflow-y: auto; }
    }

    .v-card {
      border-radius: 18px;
      border: 2.5px solid #eab308;
      background: linear-gradient(180deg, #5c0808 0%, #240303 55%, #0f0101 100%);
      box-shadow: 0 6px 20px rgba(0,0,0,0.85), inset 0 0 18px rgba(250, 204, 21, 0.25);
      display: flex; flex-direction: column; align-items: center; justify-content: space-between;
      padding: 14px 10px; text-align: center; cursor: pointer; position: relative; overflow: hidden;
      transition: transform 0.2s, box-shadow 0.2s;
    }
    .v-card:hover {
      transform: translateY(-4px);
      border-color: #fef08a;
      box-shadow: 0 0 25px rgba(250, 204, 21, 0.7);
    }

    /* Card 1: Website Chính Chủ TM79.WIN */
    .brand-box-79 {
      background: rgba(0,0,0,0.75); border: 2px solid #facc15;
      padding: 4px 16px; border-radius: 10px; font-size: 24px; font-weight: 900;
      color: #fde047; letter-spacing: 4px; margin-top: 4px;
    }
    .btn-domain-red {
      background: linear-gradient(180deg, #ef4444, #991b1b);
      border: 2px solid #fef08a; color: #fff; font-weight: 900;
      padding: 7px 16px; border-radius: 999px; font-size: 14px;
      box-shadow: 0 4px 12px rgba(220, 38, 38, 0.8);
    }

    /* Game Visuals & Pot Counters */
    .art-3d { font-size: 64px; filter: drop-shadow(0 8px 10px rgba(0,0,0,0.9)); margin: 6px 0; }
    .game-title-big { font-size: 24px; line-height: 1.1; letter-spacing: 0.5px; }
    .pot-pill {
      width: 100%; background: rgba(0,0,0,0.75); border: 1px solid #ca8a04;
      border-radius: 999px; padding: 4px 8px; font-size: 12px; font-weight: 800; color: #fde047;
      margin-top: 6px;
    }
    .dual-pot {
      width: 100%; font-size: 11px; font-weight: 800; color: #fef08a;
      background: rgba(0,0,0,0.65); border-radius: 10px; padding: 5px; margin-top: 4px;
      line-height: 1.5;
    }
    .dots-history {
      width: 100%; background: rgba(0,0,0,0.8); border-radius: 999px;
      padding: 3px 6px; font-size: 10px; letter-spacing: 2px; margin-top: 6px;
      border: 1px solid rgba(250, 204, 21, 0.3);
    }
    .mini-float {
      position: absolute; right: 8px; bottom: 52px;
      width: 52px; height: 52px; border-radius: 50%;
      background: radial-gradient(circle, #dc2626, #450a0a);
      border: 2px solid #fde047; display: flex; flex-direction: column;
      align-items: center; justify-content: center; font-size: 9px; font-weight: 900;
      box-shadow: 0 0 12px rgba(250, 204, 21, 0.8);
    }

    /* BOTTOM DOCK BAR */
    .bottom-dock {
      height: 62px;
      background: linear-gradient(180deg, #2b0404 0%, #120101 100%);
      border-top: 2px solid #ca8a04;
      display: flex; align-items: center; justify-content: space-between;
      padding: 0 18px; position: relative;
    }
    .player-panel { display: flex; align-items: center; gap: 10px; }
    .player-ava {
      width: 46px; height: 46px; border-radius: 50%;
      border: 2px solid #facc15; background: radial-gradient(circle, #fde047, #991b1b);
      display: flex; align-items: center; justify-content: center; font-weight: 900; color: #2b0404;
    }
    .center-actions { display: flex; align-items: center; gap: 14px; }
    .dock-big-btn {
      background: linear-gradient(180deg, #7f1d1d 0%, #3b0505 100%);
      border: 2px solid #facc15; border-radius: 14px;
      padding: 8px 26px; font-size: 16px; cursor: pointer;
      box-shadow: 0 0 15px rgba(250, 204, 21, 0.35);
    }
    .dock-icons { display: flex; align-items: center; gap: 14px; font-size: 20px; }

    /* GAME MODALS */
    .game-dialog {
      width: 100%; max-width: 680px;
      background: linear-gradient(180deg, #7f1d1d, #240303);
      border: 2.5px solid #facc15; border-radius: 22px; padding: 22px; position: relative;
    }
    .btn-close {
      position: absolute; top: 12px; right: 12px; width: 32px; height: 32px;
      border-radius: 50%; background: #000; border: 1.5px solid #facc15; color: #facc15;
      font-weight: 900; cursor: pointer;
    }
    .tx-grid { display: grid; grid-template-columns: 1fr 140px 1fr; gap: 12px; align-items: center; margin: 18px 0; }
    .tx-side { background: rgba(0,0,0,0.6); border: 2px solid #facc15; border-radius: 16px; padding: 14px; text-align: center; }
    .bowl {
      width: 120px; height: 120px; border-radius: 50%; margin: 0 auto;
      background: linear-gradient(180deg, #fde047, #a16207); padding: 4px;
      display: flex; align-items: center; justify-content: center;
    }
    .bowl-core {
      width: 100%; height: 100%; border-radius: 50%; background: #1f0202;
      display: flex; flex-direction: column; align-items: center; justify-content: center;
    }
    .chip-row { display: flex; justify-content: center; gap: 8px; margin-top: 12px; }
    .chip {
      padding: 7px 14px; border-radius: 8px; background: #000;
      border: 1.5px solid #facc15; color: #fde047; font-weight: 800; font-size: 12px; cursor: pointer;
    }
    .chip.active { background: #facc15; color: #2b0404; }
  </style>
</head>
<body>
  <div class="bg-stage"></div>
  <canvas id="fx-canvas"></canvas>

  <!-- 1. LOADING -->
  <div id="screen-loading" class="overlay">
    <div class="load-logo">
      <div style="font-size:38px;">👑</div>
      <div class="gold-3d" style="font-size:38px;">TM79</div>
      <div class="btn-domain-red" style="font-size:11px; padding:3px 12px; margin-top:4px;">TM79.WIN</div>
    </div>
    <p style="font-size:13px; color:#fef08a;">TM79 là game xu giải trí không thể rút tiền hay đổi thưởng.</p>
    <div class="progress-box">
      <div id="load-bar" class="progress-fill" style="width:15%"></div>
    </div>
    <p id="load-text" style="font-size:12px; color:#facc15; margin-top:8px;">Đang kết nối đến máy chủ ... 15%</p>
  </div>

  <!-- 2. AUTH -->
  <div id="screen-auth" class="modal-bg hidden">
    <div class="auth-card">
      <div style="font-size:32px;">👑</div>
      <h2 class="gold-3d" style="font-size:22px; margin:6px 0;">CHÀO MỪNG ĐẾN TM79.WIN</h2>
      <p style="font-size:12px; color:#fef08a;">Tặng ngay <b style="color:#facc15;">10.000.000 Xu Ảo</b> trải nghiệm giải trí</p>
      <input id="input-username" class="auth-input" type="text" placeholder="Nhập tên nhân vật của bạn..." />
      <button onclick="registerUser()" class="btn-gold">VÀO SẢNH NHẬN 10 TRIỆU XU</button>
    </div>
  </div>

  <!-- 3. MAIN LOBBY (CHUẨN BỐ CỤC 100%) -->
  <div id="screen-lobby" class="lobby-wrap hidden">
    <!-- Top Header -->
    <div class="top-header">
      <div class="ticker-box">
        <div class="ticker-move">🎉 Chúc mừng người chơi <b>minhanh88</b> thắng <b>8.888.888 xu ảo</b> tại Tài Xỉu • <b>hoangnam99</b> nổ hũ <b>25.000.000 xu ảo</b>!</div>
      </div>

      <div class="center-crest">
        <div style="font-size:14px; line-height:1;">👑</div>
        <div class="gold-3d" style="font-size:20px; line-height:1.1;">TM79</div>
        <div style="font-size:10px; font-weight:900; color:#fde047; letter-spacing:2px;">7 • 9</div>
      </div>

      <div class="right-status">
        <span id="ui-phone-status" style="color:#fca5a5; font-size:11px; font-weight:700;">Chưa liên kết SĐT (Khóa 24h)</span>
        <button onclick="openPhoneModal()" class="link-pill">📱 Liên Kết SĐT</button>
      </div>
    </div>

    <!-- Category Tabs -->
    <div class="tabs-bar">
      <div class="badge-18">18+</div>
      <div class="tabs-center">
        <button class="tab-btn active">ALL GAMES</button>
        <button class="tab-btn">YÊU THÍCH ★</button>
        <button class="tab-btn" onclick="openGame('slots')">SLOTS</button>
        <button class="tab-btn" onclick="openGame('taixiu')">LIVE 🟢</button>
        <button class="tab-btn">KHÁC</button>
      </div>
      <div class="top-icons">
        <div class="icon-badge" onclick="claimFreeCoins()">🧧<br><span style="color:#fde047;">LÌ XÌ</span></div>
        <div class="icon-badge" onclick="alert('TM79.WIN là trò chơi mô phỏng giải trí bằng xu ảo, không quy đổi tiền thật.')">⚠️<br><span style="color:#fca5a5;">LƯU Ý</span></div>
      </div>
    </div>

    <!-- 5 Vertical Cards -->
    <div class="cards-stage">
      <!-- Card 1: Banner TM79.WIN -->
      <div class="v-card">
        <div style="margin-top:8px;">
          <div style="font-size:38px;">👑</div>
          <div class="gold-3d" style="font-size:36px; line-height:1;">TM79</div>
          <div class="brand-box-79">7 • 9</div>
        </div>
        <div>
          <div style="font-size:12px; font-weight:800; color:#fef08a; margin-bottom:6px;">WEBSITE CHÍNH CHỦ</div>
          <div class="btn-domain-red">TM79.WIN</div>
        </div>
        <div style="font-size:11px; color:#fde047;">🪙 Xu Ảo Giải Trí 100%</div>
      </div>

      <!-- Card 2: TÀI XỈU -->
      <div class="v-card" onclick="openGame('taixiu')">
        <div class="gold-3d game-title-big" style="align-self:flex-start; font-size:28px;">TÀI</div>
        <div class="art-3d">🎲🎲</div>
        <div class="gold-3d game-title-big" style="align-self:flex-end; font-size:28px;">XỈU</div>
        <div style="width:100%;">
          <div class="pot-pill">🪙 <span id="card-tx-pot">1,317,375,280</span></div>
          <div class="dots-history" id="card-tx-dots">⚪⚫⚪⚪⚫⚪⚫⚪⚪</div>
        </div>
      </div>

      <!-- Card 3: TÀI XỈU MD5 -->
      <div class="v-card" onclick="openGame('taixiu')">
        <div style="font-size:11px; color:#fde047; font-weight:800;">PHIÊN #<span id="card-session">1001</span></div>
        <div class="art-3d">🧧🎲</div>
        <div class="gold-3d game-title-big" style="font-size:21px;">TÀI XỈU MD5</div>
        <div style="width:100%;">
          <div class="dual-pot">
            <div>⚫ <span id="card-tai-val">1,451,615,714</span></div>
            <div>⚪ <span id="card-xiu-val">1,905,443,367</span></div>
          </div>
          <div class="dots-history">⚫⚪⚫⚫⚪⚪⚫⚪⚫</div>
        </div>
      </div>

      <!-- Card 4: XÓC ĐĨA -->
      <div class="v-card" onclick="alert('Bàn Xóc Đĩa xu ảo đang đồng bộ dữ liệu!')">
        <div style="font-size:11px; color:#fde047; font-weight:800;">BÀN VIP</div>
        <div class="art-3d">🥣🪙</div>
        <div class="gold-3d game-title-big" style="font-size:23px;">XÓC ĐĨA</div>
        <div style="width:100%;">
          <div class="pot-pill">🪙 156,079,521,200</div>
          <div class="dots-history">🔴⚪🔴🔴⚪⚪🔴⚪🔴</div>
        </div>
      </div>

      <!-- Card 5: SICBO / QUAY HŨ -->
      <div class="v-card" onclick="openGame('slots')">
        <div style="font-size:12px; color:#fde047; font-weight:900;">x888 • NỔ HŨ</div>
        <div class="art-3d">🎰🏮</div>
        <div class="mini-float" onclick="event.stopPropagation(); openGame('slots');"><span>🎮</span>MINI<br>GAME</div>
        <div>
          <div class="gold-3d game-title-big" style="font-size:22px;">QUAY HŨ</div>
          <div style="font-size:13px; font-weight:900; color:#fca5a5;">ĐẠI PHÚ QUÝ</div>
        </div>
        <div class="pot-pill">Hũ: 88,888,888</div>
      </div>
    </div>

    <!-- Bottom Dock -->
    <div class="bottom-dock">
      <div class="player-panel">
        <div class="player-ava">VIP</div>
        <div>
          <div id="ui-username" style="font-weight:800; font-size:14px; color:#fff;">Player</div>
          <div style="color:#facc15; font-weight:900; font-size:15px;">🪙 <span id="ui-coins">10,000,000</span></div>
        </div>
      </div>

      <div class="center-actions">
        <button class="dock-big-btn gold-3d" onclick="claimFreeCoins()">NHẬN XU FREE</button>
        <button class="dock-big-btn gold-3d" onclick="openGame('slots')">LỘC LÁ</button>
      </div>

      <div class="dock-icons">
        <span style="cursor:pointer;" onclick="openGame('taixiu')" title="Tài Xỉu">🎲</span>
        <span style="cursor:pointer;" onclick="openPhoneModal()" title="Bảo mật SĐT">🛡️</span>
        <span style="cursor:pointer;" onclick="alert('Hòm thư: Chào mừng bạn đến với cổng game giải trí xu ảo TM79.WIN!')" title="Hòm thư">✉️</span>
        <span style="cursor:pointer;" title="Cài đặt">☰</span>
      </div>
    </div>
  </div>

  <!-- MODAL TÀI XỈU -->
  <div id="modal-taixiu" class="modal-bg hidden">
    <div class="game-dialog">
      <button class="btn-close" onclick="closeGames()">✕</button>
      <div style="text-align:center;">
        <h3 class="gold-3d" style="font-size:22px;">TÀI XỈU • PHIÊN #<span id="tx-session">1001</span></h3>
        <p id="tx-status" style="font-size:12px; color:#fde047; margin-top:4px;">Đang nhận cược xu ảo...</p>
      </div>
      <div class="tx-grid">
        <div class="tx-side">
          <div class="gold-3d" style="font-size:26px;">TÀI</div>
          <div style="font-size:11px; color:#ccc; margin-bottom:6px;">(11 - 17 điểm)</div>
          <div style="font-size:12px; color:#fde047;">Tổng: <b id="tx-total-tai">0</b></div>
          <div style="font-size:12px; color:#4ade80; margin:6px 0 10px;">Bạn đặt: <b id="tx-my-tai">0</b></div>
          <button class="btn-gold" onclick="placeBet('TAI')">ĐẶT TÀI</button>
        </div>
        <div style="text-align:center;">
          <div class="bowl">
            <div class="bowl-core">
              <span id="tx-timer" style="font-size:34px; font-weight:900;">35</span>
              <div id="tx-dice-box" class="hidden" style="font-size:15px; font-weight:900; color:#facc15; margin-top:4px;">6 • 6 • 6</div>
            </div>
          </div>
          <div id="tx-result-text" style="margin-top:8px; font-weight:900; color:#fde047; font-size:13px; height:18px;"></div>
        </div>
        <div class="tx-side" style="border-color:#f87171;">
          <div style="font-size:26px; font-weight:900; color:#f87171;">XỈU</div>
          <div style="font-size:11px; color:#ccc; margin-bottom:6px;">(4 - 10 điểm)</div>
          <div style="font-size:12px; color:#fde047;">Tổng: <b id="tx-total-xiu">0</b></div>
          <div style="font-size:12px; color:#4ade80; margin:6px 0 10px;">Bạn đặt: <b id="tx-my-xiu">0</b></div>
          <button class="btn-gold" style="background:#ef4444; color:#fff;" onclick="placeBet('XIU')">ĐẶT XỈU</button>
        </div>
      </div>
      <div class="chip-row">
        <button class="chip" onclick="setChip(100000, this)">100K</button>
        <button class="chip" onclick="setChip(500000, this)">500K</button>
        <button class="chip active" onclick="setChip(1000000, this)">1M</button>
        <button class="chip" onclick="setChip(5000000, this)">5M</button>
      </div>
    </div>
  </div>

  <!-- MODAL QUAY HŨ -->
  <div id="modal-slots" class="modal-bg hidden">
    <div class="auth-card">
      <button class="btn-close" onclick="closeGames()">✕</button>
      <h3 class="gold-3d" style="font-size:22px;">QUAY HŨ ĐẠI PHÚ QUÝ</h3>
      <p style="font-size:12px; color:#fef08a; margin-top:4px;">Mức quay: 500.000 xu ảo / lượt</p>
      <div style="display:grid; grid-template-columns:repeat(3,1fr); gap:10px; background:#000; padding:14px; border-radius:14px; border:1.5px solid #facc15; margin:16px 0; font-size:42px;">
        <div id="slot-1" style="background:#3b0505; padding:14px 0; border-radius:10px;">🧧</div>
        <div id="slot-2" style="background:#3b0505; padding:14px 0; border-radius:10px;">💰</div>
        <div id="slot-3" style="background:#3b0505; padding:14px 0; border-radius:10px;">🏮</div>
      </div>
      <p id="slot-msg" style="font-size:12px; font-weight:700; color:#fde047; height:20px; margin-bottom:12px;">Bấm QUAY để thử vận may!</p>
      <button class="btn-gold" onclick="spinSlots()">QUAY HŨ NGAY (500K)</button>
    </div>
  </div>

  <!-- MODAL SĐT -->
  <div id="modal-phone" class="modal-bg hidden">
    <div class="auth-card" style="max-width:360px;">
      <button class="btn-close" onclick="closePhoneModal()">✕</button>
      <h3 class="gold-3d" style="font-size:19px;">LIÊN KẾT SỐ ĐIỆN THOẠI</h3>
      <p style="font-size:11px; color:#fef08a; margin:8px 0 14px;">Bảo vệ tài khoản vĩnh viễn, không bị khóa tự động sau 24 giờ.</p>
      <div style="display:flex; gap:8px; margin-bottom:14px;">
        <select id="phone-code" style="background:#000; border:1.5px solid #facc15; border-radius:8px; padding:10px; color:#fde047; font-weight:700;">
          <option value="+84">+84 (VN)</option>
          <option value="+1">+1 (US)</option>
          <option value="+81">+81 (JP)</option>
          <option value="+82">+82 (KR)</option>
        </select>
        <input id="phone-number" type="tel" placeholder="Nhập số điện thoại..." style="width:100%; background:#000; border:1.5px solid #facc15; border-radius:8px; padding:10px; color:#fff; outline:none;" />
      </div>
      <button class="btn-gold" onclick="submitPhone()">XÁC NHẬN LIÊN KẾT</button>
    </div>
  </div>

  <script>
    // Hiệu ứng hạt vàng lấp lánh nền sau
    const canvas = document.getElementById('fx-canvas');
    const ctx = canvas.getContext('2d');
    let W = canvas.width = window.innerWidth;
    let H = canvas.height = window.innerHeight;
    window.addEventListener('resize', () => { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; });
    const sparks = Array.from({ length: 35 }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: 1.5 + Math.random() * 2.5, vy: -0.4 - Math.random() * 0.8, a: Math.random()
    }));
    function loopFx() {
      ctx.clearRect(0, 0, W, H);
      sparks.forEach(s => {
        s.y += s.vy; if (s.y < 0) s.y = H;
        ctx.globalAlpha = 0.4 + Math.sin(Date.now() * 0.005 + s.x) * 0.4;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047'; ctx.fill();
      });
      requestAnimationFrame(loopFx);
    }
    loopFx();

    const socket = io();
    let currentUser = { username: "Khách", coins: 10000000, phoneLinked: false };
    let selectedChip = 1000000;
    let myBetTai = 0, myBetXiu = 0;
    let currentPhase = 'BETTING';
    let paidThisRound = false;

    let progress = 15;
    const loadTimer = setInterval(() => {
      progress += 22;
      if (progress >= 100) {
        progress = 100; clearInterval(loadTimer);
        setTimeout(() => {
          document.getElementById('screen-loading').classList.add('hidden');
          document.getElementById('screen-auth').classList.remove('hidden');
        }, 250);
      }
      document.getElementById('load-bar').style.width = progress + '%';
      document.getElementById('load-text').innerText = 'Đang kết nối đến máy chủ ... ' + progress + '%';
    }, 200);

    function updateUI() {
      document.getElementById('ui-username').innerText = currentUser.username;
      document.getElementById('ui-coins').innerText = currentUser.coins.toLocaleString('en-US');
      if (currentUser.phoneLinked) {
        const st = document.getElementById('ui-phone-status');
        st.innerText = 'Tài khoản vĩnh viễn ✓';
        st.style.color = '#4ade80';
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
      document.querySelectorAll('.chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    }

    function placeBet(side) {
      if (currentPhase !== 'BETTING') return alert('Đã hết thời gian đặt cược phiên này!');
      if (currentUser.coins < selectedChip) return alert('Không đủ xu ảo! Bấm "NHẬN XU FREE" bên dưới.');
      currentUser.coins -= selectedChip;
      if (side === 'TAI') myBetTai += selectedChip;
      else myBetXiu += selectedChip;
      document.getElementById('tx-my-tai').innerText = myBetTai.toLocaleString('en-US');
      document.getElementById('tx-my-xiu').innerText = myBetXiu.toLocaleString('en-US');
      updateUI();
    }

    socket.on('game_tick', (state) => {
      currentPhase = state.phase;
      document.getElementById('card-session').innerText = state.sessionId;
      document.getElementById('tx-session').innerText = state.sessionId;
      document.getElementById('tx-timer').innerText = state.timeLeft;
      document.getElementById('card-tai-val').innerText = state.totalTai.toLocaleString('en-US');
      document.getElementById('card-xiu-val').innerText = state.totalXiu.toLocaleString('en-US');
      document.getElementById('card-tx-pot').innerText = (state.totalTai + state.totalXiu).toLocaleString('en-US');
      document.getElementById('card-tx-dots').innerText = state.history.join('');
      document.getElementById('tx-total-tai').innerText = state.totalTai.toLocaleString('en-US');
      document.getElementById('tx-total-xiu').innerText = state.totalXiu.toLocaleString('en-US');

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
        document.getElementById('slot-msg').innerText = '🎉 NỔ HŨ! +' + win.toLocaleString('en-US') + ' XU!';
      } else if (r1 === r2 || r2 === r3 || r1 === r3) {
        currentUser.coins += 1000000;
        document.getElementById('slot-msg').innerText = '✨ Trúng cặp lộc! +1.000.000 xu!';
      } else {
        document.getElementById('slot-msg').innerText = 'Chúc bạn may mắn ở lượt sau!';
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
