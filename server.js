const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;
const AUTH_TOKEN = process.env.AUTH_TOKEN || '';
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const TTL_MS = 15 * 60 * 1000; // auto-delete after 15 minutes

const UPLOAD_DIR = '/tmp/nw-audio';
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: UPLOAD_DIR,
  filename: (_req, file, cb) => {
    const ts = Date.now();
    const ext = path.extname(file.originalname) || '.wav';
    cb(null, `${ts}${ext}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 100 * 1024 * 1024 } });

// Health check — always public
app.get('/health', (_req, res) => res.json({ ok: true }));

// GET /audio/:name — public so Volcengine can fetch it
app.get('/audio/:name', (req, res) => {
  const name = path.basename(req.params.name);
  const filepath = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(filepath)) return res.status(404).json({ error: 'Not found or expired' });
  res.setHeader('Content-Type', 'audio/wav');
  res.sendFile(filepath);
});

// Auth check for upload — skip if AUTH_TOKEN not set
app.use((req, res, next) => {
  if (!AUTH_TOKEN) return next();
  if (req.headers['x-upload-token'] === AUTH_TOKEN) return next();
  res.status(401).json({ error: 'Unauthorized' });
});

// POST /upload  →  { url: "https://..." }
app.post('/upload', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file' });
  const url = `${BASE_URL}/audio/${req.file.filename}`;
  setTimeout(() => fs.unlink(req.file.path, () => {}), TTL_MS);
  res.json({ url });
});

app.listen(PORT, () => console.log(`nanowhisper-relay listening on ${PORT}`));
