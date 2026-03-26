// ============================================
// Express Server Entry Point
// ============================================

import express from 'express';
import cors from 'cors';
import path from 'path';
import { env, validateEnv } from './config/env';

// Import API routes
import botRoutes from './api/routes/bot';
import meetingsRoutes from './api/routes/meetings';

// Validate environment variables
validateEnv();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} | ${req.method} ${req.path}`);
  next();
});

// ============================================
// API Routes
// ============================================
app.use('/api/bot', botRoutes);
app.use('/api/meetings', meetingsRoutes);

// Serve dashboard static files
app.use('/dashboard', express.static(path.join(__dirname, '../dashboard')));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AI Meeting Bot',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Root endpoint — redirect to dashboard
app.get('/', (_req, res) => {
  res.redirect('/dashboard');
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Server error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: env.nodeEnv === 'development' ? err.message : undefined,
  });
});

// ============================================
// Start Server
// ============================================
app.listen(env.port, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║          🤖 AI Meeting Bot Server            ║
╠══════════════════════════════════════════════╣
║                                              ║
║   Server:  http://localhost:${env.port}            ║
║   Mode:    ${env.nodeEnv.padEnd(32)}║
║   Bot:     ${env.botName.padEnd(32)}║
║                                              ║
║   Dashboard: http://localhost:${env.port}/dashboard  ║
║                                              ║
║   API Endpoints:                             ║
║   POST /api/bot/join     — Join a meeting    ║
║   POST /api/bot/leave    — Leave a meeting   ║
║   GET  /api/meetings     — List meetings     ║
║   GET  /api/meetings/:id — Meeting details   ║
║                                              ║
╚══════════════════════════════════════════════╝
  `);
});

export default app;
