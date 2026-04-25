// routes/chat.js — Chat proxy, sessions, messages, feedback
const express   = require('express');
const multer    = require('multer');
const fetch     = require('node-fetch');
const FormData  = require('form-data');
const auth      = require('../middleware/auth');
const Message   = require('../models/Message');
const Session   = require('../models/Session');
const Analytics = require('../models/Analytics');

const router  = express.Router();

// Multer: store files in memory (forward to n8n)
const upload  = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'text/plain', 'text/csv',
      'image/jpeg', 'image/png', 'image/gif', 'image/webp',
      'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/webm',
    ];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new Error(`File type not supported: ${file.mimetype}`));
  },
});

// ── Helpers ──────────────────────────────────────────────────────────────

// Get today's date string YYYY-MM-DD
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// Upsert analytics for today
async function trackAnalytics(userId, fields) {
  try {
    await Analytics.findOneAndUpdate(
      { userId, date: todayStr() },
      { $inc: fields },
      { upsert: true, new: true }
    );
  } catch (_) {}
}

// Upsert session record
async function upsertSession(userId, sessionId, title, agentUsed) {
  try {
    const update = {
      $inc:  { msgCount: 1 },
      $set:  { updatedAt: new Date() },
      $setOnInsert: { userId, sessionId, createdAt: new Date() },
    };
    if (title)     update.$set.title = title.slice(0, 60);
    if (agentUsed) update.$addToSet = { agentsUsed: agentUsed };
    await Session.findOneAndUpdate({ sessionId }, update, { upsert: true });
  } catch (_) {}
}

// ── POST /api/chat ────────────────────────────────────────────────────────
// Handles both JSON and multipart/form-data (file upload)
router.post('/', auth, upload.single('file0'), async (req, res) => {
  try {
    const message   = req.body.message   || '';
    const sessionId = req.body.sessionId || 'session-default';
    const webSearch = req.body.webSearch === 'true' || req.body.webSearch === true;
    const context   = req.body.context   || '';
    const userId    = req.user._id;

    if (!message && !req.file) {
      return res.status(400).json({ error: 'Message or file required.' });
    }

    // Save user message
    const displayText = message || (req.file ? `📎 ${req.file.originalname}` : '');
    const userMsg = await Message.create({
      userId, sessionId,
      role: 'user',
      text: displayText,
      fileAttached: !!req.file,
      fileName: req.file?.originalname || '',
      webSearch,
    });

    // Build session title from first user message
    await upsertSession(userId, sessionId, displayText || 'File upload', null);

    // ── Forward to n8n ──────────────────────────────────────────────────
    let n8nResponse;
    const n8nUrl = process.env.N8N_WEBHOOK_URL;

    if (req.file) {
      // Multipart: attach file
      const fd = new FormData();
      fd.append('message',   message);
      fd.append('sessionId', sessionId);
      fd.append('userId',    userId.toString());
      fd.append('webSearch', webSearch.toString());
      fd.append('context',   context);
      fd.append('file0', req.file.buffer, {
        filename:    req.file.originalname,
        contentType: req.file.mimetype,
      });

      const resp = await fetch(n8nUrl, { method: 'POST', body: fd, headers: fd.getHeaders(), timeout: 60000 });
      if (!resp.ok) throw new Error(`n8n responded with ${resp.status}`);
      n8nResponse = await resp.json();
    } else {
      // JSON
      const resp = await fetch(n8nUrl, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ message, sessionId, userId: userId.toString(), webSearch, context }),
        timeout: 60000,
      });
      if (!resp.ok) throw new Error(`n8n responded with ${resp.status}`);
      n8nResponse = await resp.json();
    }

    // n8n can return an array or object
    const data       = Array.isArray(n8nResponse) ? n8nResponse[0] : n8nResponse;
    const outputText = data.output || data.text || data.response || data.message || 'Done.';
    const agentUsed  = data.agent_used || data.agentUsed || '';
    const confidence = data.confidence || '';

    // Save AI message
    const aiMsg = await Message.create({
      userId, sessionId,
      role: 'ai',
      text: outputText,
      agentUsed, confidence, webSearch,
    });

    // Update session + analytics
    await upsertSession(userId, sessionId, null, agentUsed);

    const analyticsUpdate = { messages: 1 };
    if (req.file)  analyticsUpdate.filesProcessed = 1;
    if (webSearch) analyticsUpdate.webSearches    = 1;
    if (agentUsed) {
      const knownAgents = ['gmail_agent','task_agent','research_agent','librarian_brain','news_agent'];
      if (knownAgents.includes(agentUsed)) analyticsUpdate[`agents.${agentUsed}`] = 1;
    }
    await trackAnalytics(userId, analyticsUpdate);

    res.json({
      output:     outputText,
      agent_used: agentUsed,
      confidence,
      msgId:      aiMsg._id.toString(),
      sessionId,
    });

  } catch (err) {
    console.error('Chat error:', err.message);
    // Return a graceful error the frontend can display
    res.status(502).json({
      error:  'Failed to get AI response.',
      detail: err.message,
      output: `⚠️ **Could not reach the AI engine.**\n\n\`${err.message}\`\n\nMake sure your n8n workflow is running and the webhook URL is correct in **.env**.`,
    });
  }
});

// ── GET /api/chat/sessions ────────────────────────────────────────────────
router.get('/sessions', auth, async (req, res) => {
  try {
    const sessions = await Session.find({ userId: req.user._id })
      .sort({ updatedAt: -1 })
      .limit(100);
    res.json({ sessions });
  } catch (err) {
    res.status(500).json({ error: 'Could not load sessions.' });
  }
});

// ── GET /api/chat/sessions/:id/messages ──────────────────────────────────
router.get('/sessions/:id/messages', auth, async (req, res) => {
  try {
    const messages = await Message.find({
      userId:    req.user._id,
      sessionId: req.params.id,
    }).sort({ createdAt: 1 }).limit(200);
    res.json({ messages });
  } catch (err) {
    res.status(500).json({ error: 'Could not load messages.' });
  }
});

// ── DELETE /api/chat/sessions/:id ────────────────────────────────────────
router.delete('/sessions/:id', auth, async (req, res) => {
  try {
    await Promise.all([
      Session.deleteOne({ sessionId: req.params.id, userId: req.user._id }),
      Message.deleteMany({ sessionId: req.params.id, userId: req.user._id }),
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not delete session.' });
  }
});

// ── POST /api/chat/feedback ───────────────────────────────────────────────
router.post('/feedback', auth, async (req, res) => {
  try {
    const { msgId, feedback } = req.body;
    if (!msgId || !['up', 'down'].includes(feedback)) {
      return res.status(400).json({ error: 'Invalid feedback.' });
    }

    await Message.findOneAndUpdate(
      { _id: msgId, userId: req.user._id },
      { feedback }
    );

    const increment = feedback === 'up' ? { feedbackUp: 1 } : { feedbackDown: 1 };
    await trackAnalytics(req.user._id, increment);

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: 'Could not save feedback.' });
  }
});

module.exports = router;
