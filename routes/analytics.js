// routes/analytics.js — Usage analytics
const express   = require('express');
const auth      = require('../middleware/auth');
const Analytics = require('../models/Analytics');
const Session   = require('../models/Session');
const Message   = require('../models/Message');

const router = express.Router();

// ── GET /api/analytics/ping ───────────────────────────────────────────────
// Public health check used by the frontend status indicator
router.get('/ping', (req, res) => {
  res.json({ ok: true, ts: new Date().toISOString() });
});

// ── GET /api/analytics ────────────────────────────────────────────────────
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user._id;

    // Last 7 days of analytics
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6);
    const dateStr = sevenDaysAgo.toISOString().slice(0, 10);

    const rows = await Analytics.find({
      userId,
      date: { $gte: dateStr },
    }).sort({ date: 1 });

    // Totals
    const totals = rows.reduce(
      (acc, r) => ({
        messages:       acc.messages       + r.messages,
        filesProcessed: acc.filesProcessed + r.filesProcessed,
        webSearches:    acc.webSearches    + r.webSearches,
        feedbackUp:     acc.feedbackUp     + r.feedbackUp,
        feedbackDown:   acc.feedbackDown   + r.feedbackDown,
      }),
      { messages: 0, filesProcessed: 0, webSearches: 0, feedbackUp: 0, feedbackDown: 0 }
    );

    // Total sessions
    totals.sessions = await Session.countDocuments({ userId });

    // Agent totals
    const agents = {};
    const agentKeys = ['gmail_agent','task_agent','research_agent','librarian_brain','news_agent'];
    agentKeys.forEach(k => {
      const total = rows.reduce((s, r) => s + (r.agents?.[k] || 0), 0);
      if (total > 0) agents[k] = total;
    });

    // Daily message counts for chart
    const daily = rows.map(r => ({ date: r.date, count: r.messages }));

    // Feedback totals
    const feedback = { up: totals.feedbackUp, down: totals.feedbackDown };

    res.json({ totals, agents, daily, feedback });
  } catch (err) {
    console.error('Analytics error:', err);
    res.status(500).json({ error: 'Could not load analytics.' });
  }
});

module.exports = router;
