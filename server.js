const express = require('express');
const cors = require('cors');
const config = require('./config/config');
const apiRoutes = require('./routes/api');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        success: true,
        service: 'whatsapp-web-service',
        version: '1.0.0',
        status: 'running',
        timestamp: new Date().toISOString(),
        endpoints: {
            health: '/health',
            connect: 'POST /api/whatsapp/connect',
            qr: 'GET /api/whatsapp/qr/:sessionId',
            status: 'GET /api/whatsapp/status',
            statusSession: 'GET /api/whatsapp/status/:sessionId',
            send: 'POST /api/whatsapp/send',
            disconnect: 'POST /api/whatsapp/disconnect/:sessionId'
        }
    });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        service: 'whatsapp-web-service'
    });
});

// API routes
app.use('/api', apiRoutes);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Endpoint not found'
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).json({
        success: false,
        error: err.message || 'Internal server error'
    });
});

// Start server
const PORT = config.port;
app.listen(PORT, () => {
    console.log(`WhatsApp Web Service is running on port ${PORT}`);
    console.log(`Environment: ${config.nodeEnv}`);
    console.log(`API Token: ${config.apiToken ? 'Configured' : 'Not configured (development mode)'}`);
    console.log(`Session Storage: ${config.sessionStoragePath}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully...');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully...');
    process.exit(0);
});

