// config/db.js — MongoDB Atlas connection
const mongoose = require('mongoose');

async function connectDB() {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
    });
    console.log(`✅  MongoDB connected → ${conn.connection.host}`);
  } catch (err) {
    console.error('❌  MongoDB connection error:', err.message);
    console.error('   Check your MONGODB_URI in .env');
    process.exit(1);
  }
}

// Handle connection events
mongoose.connection.on('disconnected', () => {
  console.warn('⚠️  MongoDB disconnected — will auto-reconnect');
});

mongoose.connection.on('error', (err) => {
  console.error('❌  MongoDB error:', err.message);
});

module.exports = connectDB;
