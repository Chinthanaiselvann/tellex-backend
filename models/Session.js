// models/Session.js — Chat session schema
const mongoose = require('mongoose');

const SessionSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sessionId: { type: String, required: true, unique: true },
  title:     { type: String, default: 'New Chat' },
  msgCount:  { type: Number, default: 0 },
  agentsUsed:{ type: [String], default: [] },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

SessionSchema.index({ userId: 1, updatedAt: -1 });

module.exports = mongoose.model('Session', SessionSchema);
