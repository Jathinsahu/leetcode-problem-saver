const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_change_me';
const PORT = process.env.PORT || 3000;

const app = express();
app.use(cors({ origin: '*'}));
app.use(express.json());

// Initialize SQLite DB
const db = new Database('db.sqlite');

// Create tables if not exists
const createUsers = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL
);
`;
const createProblems = `
CREATE TABLE IF NOT EXISTS problems (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(user_id, url),
  FOREIGN KEY(user_id) REFERENCES users(id)
);
`;
db.exec(createUsers);
db.exec(createProblems);

function generateToken(user) {
  return jwt.sign({ userId: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const authHeader = req.headers['authorization'] || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing token' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = { id: payload.userId, email: payload.email };
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Auth routes
app.post('/auth/register', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already registered' });
  const passwordHash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, passwordHash);
  const user = { id: info.lastInsertRowid, email };
  const token = generateToken(user);
  return res.json({ token });
});

app.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
  const user = db.prepare('SELECT id, password_hash FROM users WHERE email = ?').get(email);
  if (!user) return res.status(401).json({ error: 'Invalid email or password' });
  const ok = bcrypt.compareSync(password, user.password_hash);
  if (!ok) return res.status(401).json({ error: 'Invalid email or password' });
  const token = generateToken({ id: user.id, email });
  return res.json({ token });
});

// Problems routes
app.get('/problems', authMiddleware, (req, res) => {
  const rows = db.prepare('SELECT id, title, url, created_at FROM problems WHERE user_id = ? ORDER BY created_at DESC').all(req.user.id);
  res.json({ problems: rows });
});

app.post('/problems', authMiddleware, (req, res) => {
  const { title, url } = req.body || {};
  if (!title || !url) return res.status(400).json({ error: 'title and url required' });
  try {
    const info = db.prepare('INSERT OR IGNORE INTO problems (user_id, title, url) VALUES (?, ?, ?)').run(req.user.id, title, url);
    const row = db.prepare('SELECT id, title, url, created_at FROM problems WHERE user_id = ? AND url = ?').get(req.user.id, url);
    return res.json({ problem: row });
  } catch (e) {
    return res.status(500).json({ error: 'Failed to save problem' });
  }
});

app.delete('/problems', authMiddleware, (req, res) => {
  const url = req.query.url;
  if (!url) return res.status(400).json({ error: 'url query required' });
  const info = db.prepare('DELETE FROM problems WHERE user_id = ? AND url = ?').run(req.user.id, url);
  return res.json({ deleted: info.changes > 0 });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});