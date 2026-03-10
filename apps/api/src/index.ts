import express from 'express';
import cors from 'cors';
import routes from './routes.js';
import './websocket.js';

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Request logging
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api', routes);

// Error handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Error:', err.message);
  res.status(500).json({
    success: false,
    error: 'Internal server error'
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════════╗
║         AutoGuard AI API Server                   ║
║───────────────────────────────────────────────────║
║  HTTP Server:  http://localhost:${PORT}            ║
║  WebSocket:    ws://localhost:3001                ║
╚═══════════════════════════════════════════════════╝
  `);
});

console.log('WebSocket server running on port 3001');

export default app;