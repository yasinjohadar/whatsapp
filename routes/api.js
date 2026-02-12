const express = require('express');
const router = express.Router();
const WhatsAppClientManager = require('../whatsapp-client');
const config = require('../config/config');

const clientManager = new WhatsAppClientManager(
    config.sessionStoragePath,
    config.laravelWebhookUrl || '',
    config.apiToken || ''
);

/**
 * Middleware to verify API token
 */
function verifyToken(req, res, next) {
    const token = req.headers.authorization?.replace('Bearer ', '') || req.headers['x-api-token'];
    
    if (!config.apiToken || config.apiToken === 'your-secret-api-token-here') {
        // If no token is configured, allow all requests (development mode)
        return next();
    }
    
    if (!token || token !== config.apiToken) {
        return res.status(401).json({
            success: false,
            error: 'Unauthorized. Invalid or missing API token.'
        });
    }
    
    next();
}

/**
 * POST /api/whatsapp/connect
 * Start connection and get QR code
 */
router.post('/whatsapp/connect', verifyToken, async (req, res) => {
    try {
        const { session_id } = req.body;
        
        if (!session_id) {
            return res.status(400).json({
                success: false,
                error: 'session_id is required'
            });
        }

        // Set a longer timeout for the response
        req.setTimeout(60000); // 60 seconds
        
        const result = await clientManager.initializeClient(session_id);
        
        res.json(result);
    } catch (error) {
        console.error('Connection error:', error);
        
        // Provide more helpful error messages
        let errorMessage = error.message || 'Failed to initialize connection';
        if (errorMessage.includes('Target closed') || errorMessage.includes('Protocol error')) {
            errorMessage = 'Protocol error (Target.setDiscoverTargets): Target closed';
        }
        
        res.status(500).json({
            success: false,
            error: errorMessage
        });
    }
});

/**
 * GET /api/whatsapp/qr/:sessionId
 * Get QR code for session
 */
router.get('/whatsapp/qr/:sessionId', verifyToken, async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        const result = await clientManager.getQrCode(sessionId);
        
        res.json(result);
    } catch (error) {
        console.error('QR code error:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to get QR code'
        });
    }
});

/**
 * GET /api/whatsapp/status/:sessionId
 * Get connection status
 */
router.get('/whatsapp/status/:sessionId', verifyToken, async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        const result = await clientManager.getClientStatus(sessionId);
        
        res.json(result);
    } catch (error) {
        console.error('Status check error:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to get status'
        });
    }
});

/**
 * GET /api/whatsapp/status
 * Get general status (for test connection)
 */
router.get('/whatsapp/status', verifyToken, async (req, res) => {
    try {
        // Check if any client is connected
        const clients = clientManager.clients;
        let connected = false;
        
        for (const [sessionId, client] of clients) {
            if (client.info) {
                connected = true;
                break;
            }
        }
        
        res.json({
            success: true,
            connected: connected,
            message: connected ? 'Service is running and connected' : 'Service is running but no active connection'
        });
    } catch (error) {
        console.error('Status check error:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to get status'
        });
    }
});

/**
 * POST /api/whatsapp/send
 * Send message
 */
router.post('/whatsapp/send', verifyToken, async (req, res) => {
    try {
        const { to, message, type = 'text', session_id } = req.body;
        
        if (!to || !message) {
            return res.status(400).json({
                success: false,
                error: 'to and message are required'
            });
        }

        // Use first available session if session_id not provided
        let activeSessionId = session_id;
        if (!activeSessionId) {
            const clients = clientManager.clients;
            for (const [sid, client] of clients) {
                if (client.info) {
                    activeSessionId = sid;
                    break;
                }
            }
        }

        if (!activeSessionId) {
            return res.status(400).json({
                success: false,
                error: 'No active WhatsApp session. Please connect first.'
            });
        }

        const result = await clientManager.sendMessage(activeSessionId, to, message, type);
        
        res.json(result);
    } catch (error) {
        console.error('Send message error:', error);

        // Return unified message for WhatsApp Web client errors (details logged in whatsapp-client.js)
        const unifiedClientError = 'Failed to send message: WhatsApp Web client error. Please try again or re-scan QR.';
        const isWhatsAppClientError = error.code === 'WHATSAPP_CLIENT_ERROR' ||
            /markedUnread|static\.whatsapp\.net|undefined\s*\(reading/i.test(error.message || '');

        res.status(500).json({
            success: false,
            error: isWhatsAppClientError ? unifiedClientError : (error.message || 'Failed to send message')
        });
    }
});

/**
 * POST /api/whatsapp/disconnect/:sessionId
 * Disconnect session
 */
router.post('/whatsapp/disconnect/:sessionId', verifyToken, async (req, res) => {
    try {
        const { sessionId } = req.params;
        
        const result = await clientManager.disconnectClient(sessionId);
        
        res.json(result);
    } catch (error) {
        console.error('Disconnect error:', error);
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to disconnect'
        });
    }
});

module.exports = router;

