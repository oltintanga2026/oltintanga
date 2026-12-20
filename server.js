const express = require('express');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const BOT_TOKEN = process.env.BOT_TOKEN;
const CHANNEL = process.env.CHANNEL; // masalan @oltintanga2026_uz
const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'db.json');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let db = {};
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) {}
function saveDb() { fs.writeFileSync(DB_FILE, JSON.stringify(db)); }

// Telegram'dan kelgan initData haqiqiymi, tekshiramiz
function checkInitData(initData) {
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  p.delete('hash');
  const str = [...p.entries()].map(([k, v]) => k + '=' + v).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(BOT_TOKEN).digest();
  const calc = crypto.createHmac('sha256', secret).update(str).digest('hex');
  if (calc !== hash) return null;
  return JSON.parse(p.get('user'));
}

function getUser(id) {
  if (!db[id]) {
    db[id] = { score: 0, power: 1, energy: 500, max: 500, last: Date.now(), taskDone: false };
  }
  const u = db[id];
  const sec = Math.floor((Date.now() - u.last) / 1000);
  u.energy = Math.min(u.max, u.energy + sec);
  u.last = Date.now();
  return u;
}

function auth(req, res, next) {
  const user = checkInitData(req.body.initData || '');
  if (!user) return res.status(401).json({ error: 'auth' });
  req.u = getUser(user.id);
  next();
}

app.post('/api/state', auth, (req, res) => { saveDb(); res.json(req.u); });

app.post('/api/tap', auth, (req, res) => {
  const u = req.u;
  const n = Math.min(Math.max(parseInt(req.body.taps) || 1, 1), 20);
  for (let i = 0; i < n; i++) {
    if (u.energy >= u.power) { u.energy -= u.power; u.score += u.power; }
  }
  saveDb();
  res.json(u);
});

app.post('/api/upgrade', auth, (req, res) => {
  const u = req.u;
  const c = u.power * 50;
  if (u.score < c) return res.json({ error: 'Ball yetmaydi', ...u });
  u.score -= c; u.power += 1;
  saveDb();
  res.json(u);
});

app.post('/api/checktask', auth, async (req, res) => {
  const u = req.u;
  if (u.taskDone) return res.json({ ...u, msg: 'Mukofot allaqachon olingan' });
  const user = checkInitData(req.body.initData);
  const url = 'https://api.telegram.org/bot' + BOT_TOKEN + '/getChatMember?chat_id=' +
    encodeURIComponent(CHANNEL) + '&user_id=' + user.id;
  const r = await (await fetch(url)).json();
  const st = r.result && r.result.status;
  if (['member', 'administrator', 'creator'].includes(st)) {
    u.taskDone = true; u.score += 500; saveDb();
    return res.json({ ...u, msg: 'Mukofot: 500 ball' });
  }
  res.json({ ...u, msg: 'Siz hali obuna bo\'lmagansiz' });
});

app.listen(PORT, () => console.log('Server ishladi ' + PORT));
