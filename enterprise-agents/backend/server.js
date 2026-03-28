// ============================================
// server.js — Express App Entry Point
// ============================================
require('dotenv').config();

const express  = require('express');
const cors     = require('cors');
const mongoose = require('mongoose');

const routes = require('./routes');
const { startOverdueCheckSchedule } = require('./services/overdueCheckService');

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Middleware ─────────────────────────────
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}));
app.use(express.json({ limit: '10mb' })); // allow large transcripts
app.use(express.urlencoded({ extended: true }));

// ── Routes ─────────────────────────────────
app.use('/api', routes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.url} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

// ── Database + Server Start ─────────────────
async function startServer() {
  try {
    const mongoUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/enterprise_agents';
    
    console.log(`🔌 Connecting to MongoDB: ${mongoUri.replace(/\/\/.*:.*@/, '//***:***@')}`);
    
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true
    });
    
    console.log('✅ Connected to MongoDB Successfully');
    console.log(`📊 Database: ${mongoose.connection.name}`);

    app.listen(PORT, () => {
      console.log(`\n🚀 Enterprise Agents Backend running on http://localhost:${PORT}`);
      console.log(`📋 API Docs:`);
      console.log(`   POST /api/workflow/run        — Full 6-step autonomous workflow`);
      console.log(`   POST /api/meeting/process     — Meeting Agent only`);
      console.log(`   POST /api/onboarding/start    — Onboarding Agent only`);
      console.log(`   POST /api/sla/check           — SLA Agent only`);
      console.log(`   GET  /api/tasks               — List all tasks`);
      console.log(`   GET  /api/logs                — Agent activity logs`);
      console.log(`   GET  /api/metrics             — System metrics\n`);

      // Start the overdue task check schedule
      startOverdueCheckSchedule();
    });
  } catch (err) {
    console.error('❌ Startup failed:', err.message);
    console.error('   Make sure MongoDB is running or check your MONGODB_URI in .env');
    process.exit(1);
  }
}

startServer();
