// models/Analytics.js — Per-user daily analytics
const mongoose = require('mongoose');

const AnalyticsSchema = new mongoose.Schema({
  userId:         { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  date:           { type: String, required: true },   // "YYYY-MM-DD"
  messages:       { type: Number, default: 0 },
  filesProcessed: { type: Number, default: 0 },
  webSearches:    { type: Number, default: 0 },
  agents: {
    gmail_agent:     { type: Number, default: 0 },
    task_agent:      { type: Number, default: 0 },
    research_agent:  { type: Number, default: 0 },
    librarian_brain: { type: Number, default: 0 },
    news_agent:      { type: Number, default: 0 },
  },
  feedbackUp:   { type: Number, default: 0 },
  feedbackDown: { type: Number, default: 0 },
});

AnalyticsSchema.index({ userId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('Analytics', AnalyticsSchema);
