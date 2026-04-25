// models/Message.js — Chat message schema
const mongoose = require('mongoose');

const MessageSchema = new mongoose.Schema({
  userId:    { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  sessionId: { type: String, required: true, index: true },
  role:      { type: String, enum: ['user', 'ai'], required: true },
  text:      { type: String, required: true },
  agentUsed: { type: String, default: '' },
  confidence:{ type: String, default: '' },
  feedback:  { type: String, enum: ['up', 'down', ''], default: '' },
  fileAttached: { type: Boolean, default: false },
  fileName:  { type: String, default: '' },
  webSearch: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

// Compound index for fast session queries
MessageSchema.index({ userId: 1, sessionId: 1, createdAt: 1 });

module.exports = mongoose.model('Message', MessageSchema);
