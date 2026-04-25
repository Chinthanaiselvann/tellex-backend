// server.js — Tellex AI Backend (Express + MongoDB + JWT)
require('dotenv').config();

const express    = require('express');
const cors       = require('cors');
const rateLimit  = require('express-rate-limit');
const connectDB  = require('./config/db');

// ── Route imports ──────────────────────────────────────────────────────────
const authRoutes      = require('./routes/auth');
const chatRoutes      = require('./routes/chat');
const analyticsRoutes = require('./routes/analytics');

const app  = express();
const PORT = process.env.PORT || 3001;

// ── Connect to MongoDB ─────────────────────────────────────────────────────
connectDB();

// ── CORS ───────────────────────────────────────────────────────────────────
// Allow the frontend origin + common local dev ports
const allowedOrigins = [
  process.env.FRONTEND_URL,
  'http://localhost:5500',
  'http://127.0.0.1:5500',
  'http://localhost:3000',
  'http://localhost:8080',
  'http://localhost:8000',
  'null',   // file:// origin for opening HTML directly
].filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (Postman, mobile apps, etc.)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      // In development, allow all — remove this in strict production
      callback(null, true);
      // For strict production, use:
      // callback(new Error(`CORS: origin ${origin} not allowed`));
    }
  },
  credentials: true,
}));

// ── Body Parsers ───────────────────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ── Rate Limiting ──────────────────────────────────────────────────────────
// General limiter — 200 requests per 15 minutes per IP
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in a few minutes.' },
});

// Auth limiter — 20 login attempts per 15 minutes (prevents brute force)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

// Chat limiter — 60 messages per minute per IP
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  message: { error: 'Slow down! Too many messages. Please wait a moment.' },
});

app.use(generalLimiter);

// ── Request Logger (dev only) ──────────────────────────────────────────────
if (process.env.NODE_ENV !== 'production') {
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const ms    = Date.now() - start;
      const color = res.statusCode >= 400 ? '\x1b[31m' : '\x1b[32m';
      console.log(`${color}${req.method}\x1b[0m ${req.path} → ${res.statusCode} (${ms}ms)`);
    });
    next();
  });
}

// ── Routes ─────────────────────────────────────────────────────────────────
app.use('/api/auth',      authLimiter, authRoutes);
app.use('/api/chat',      chatLimiter, chatRoutes);
app.use('/api/analytics', analyticsRoutes);

// ── Health Check ───────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  const mongoose = require('mongoose');
  res.json({
    status:  'ok',
    service: 'Tellex AI Backend',
    db:      mongoose.connection.readyState === 1 ? 'connected' : 'disconnected',
    uptime:  Math.floor(process.uptime()) + 's',
    ts:      new Date().toISOString(),
  });
});

// Root
app.get('/', (req, res) => {
  res.json({ message: '🤖 Tellex AI Backend is running!', version: '1.0.0' });
});

// ── 404 Handler ────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

// ── Global Error Handler ───────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err.message);

  // Multer file size error
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'File too large. Maximum size is 25 MB.' });
  }
  if (err.message && err.message.startsWith('File type not supported')) {
    return res.status(415).json({ error: err.message });
  }

  res.status(500).json({ error: 'Internal server error.', detail: err.message });
});

// ── Start Server ───────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log('');
  console.log('  ████████╗███████╗██╗     ██╗     ███████╗██╗  ██╗');
  console.log('     ██╔══╝██╔════╝██║     ██║     ██╔════╝╚██╗██╔╝');
  console.log('     ██║   █████╗  ██║     ██║     █████╗   ╚███╔╝ ');
  console.log('     ██║   ██╔══╝  ██║     ██║     ██╔══╝   ██╔██╗ ');
  console.log('     ██║   ███████╗███████╗███████╗███████╗██╔╝ ██╗');
  console.log('     ╚═╝   ╚══════╝╚══════╝╚══════╝╚══════╝╚═╝  ╚═╝');
  console.log('');
  console.log(`🚀  Tellex AI Backend running on http://localhost:${PORT}`);
  console.log(`📡  n8n webhook proxy → ${process.env.N8N_WEBHOOK_URL}`);
  console.log(`🌍  Frontend origin   → ${process.env.FRONTEND_URL}`);
  console.log('');
  console.log('  Endpoints:');
  console.log('  POST   /api/auth/register');
  console.log('  POST   /api/auth/login');
  console.log('  GET    /api/auth/me');
  console.log('  POST   /api/chat');
  console.log('  GET    /api/chat/sessions');
  console.log('  GET    /api/chat/sessions/:id/messages');
  console.log('  DELETE /api/chat/sessions/:id');
  console.log('  POST   /api/chat/feedback');
  console.log('  GET    /api/analytics');
  console.log('  GET    /api/analytics/ping');
  console.log('  GET    /health');
  console.log('');
});
