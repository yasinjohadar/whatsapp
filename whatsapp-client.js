const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { URL } = require('url');

class WhatsAppClientManager {
    constructor(sessionStoragePath = './sessions', laravelWebhookUrl = '', apiToken = '') {
        this.clients = new Map();
        this.qrCodes = new Map();
        this.sessionStoragePath = sessionStoragePath;
        this.laravelWebhookUrl = (laravelWebhookUrl || '').trim();
        this.apiToken = apiToken || '';
        
        // Ensure sessions directory exists
        if (!fs.existsSync(this.sessionStoragePath)) {
            fs.mkdirSync(this.sessionStoragePath, { recursive: true });
        }
    }

    /**
     * Forward incoming message to Laravel webhook (for auto-reply).
     */
    async _forwardIncomingMessage(sessionId, msg, client) {
        if (!this.laravelWebhookUrl) return;
        
        // Skip messages from self
        if (msg.fromMe) return;
        
        // Skip status broadcasts
        if (msg.from === 'status@broadcast') return;
        
        let from = msg.from || '';
        const messageId = msg.id?._serialized || msg.id?.id || '';
        const body = msg.body || '';
        
        // Try to get the real phone number from contact
        try {
            const contact = await msg.getContact();
            if (contact) {
                // Use number (phone number) if available, otherwise use id
                if (contact.number) {
                    from = contact.number + '@c.us';
                } else if (contact.id && contact.id.user) {
                    from = contact.id.user + '@c.us';
                }
            }
        } catch (e) {
            console.log('Could not get contact info:', e.message);
        }
        
        // Determine message type
        let type = 'chat';
        if (msg.hasMedia) {
            if (msg.type === 'image') type = 'image';
            else if (msg.type === 'video') type = 'video';
            else if (msg.type === 'audio' || msg.type === 'ptt') type = 'audio';
            else if (msg.type === 'document') type = 'document';
            else if (msg.type === 'sticker') type = 'sticker';
        }
        
        const payload = JSON.stringify({
            event: 'message',
            session_id: sessionId,
            from,
            to: msg.to || '',
            body,
            messageId,
            type,
            timestamp: msg.timestamp || Math.floor(Date.now() / 1000),
            fromMe: false,
            isGroup: from.endsWith('@g.us'),
            notifyName: msg._data?.notifyName || msg.notifyName || ''
        });
        
        const url = new URL(this.laravelWebhookUrl);
        const isHttps = url.protocol === 'https:';
        const options = {
            hostname: url.hostname,
            port: url.port || (isHttps ? 443 : 80),
            path: url.pathname + url.search,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload, 'utf8')
            }
        };
        
        if (this.apiToken) {
            options.headers['Authorization'] = 'Bearer ' + this.apiToken;
            options.headers['X-Api-Token'] = this.apiToken;
        }
        
        const req = (isHttps ? https : http).request(options, (res) => {
            if (res.statusCode >= 400) {
                console.error('Webhook response error:', res.statusCode, this.laravelWebhookUrl);
            }
        });
        
        req.on('error', (err) => {
            console.error('Webhook request error:', err.message, this.laravelWebhookUrl);
        });
        
        req.setTimeout(15000, () => {
            req.destroy();
        });
        
        req.write(payload, 'utf8');
        req.end();
    }

    /**
     * Create a new WhatsApp client for a session
     */
    createClient(sessionId) {
        const sessionPath = path.join(this.sessionStoragePath, sessionId);
        
        const client = new Client({
            authStrategy: new LocalAuth({ 
                clientId: sessionId,
                dataPath: this.sessionStoragePath
            }),
            puppeteer: {
                headless: true,
                args: [
                    '--no-sandbox',
                    '--disable-setuid-sandbox',
                    '--disable-dev-shm-usage',
                    '--disable-accelerated-2d-canvas',
                    '--no-first-run',
                    '--no-zygote',
                    '--disable-gpu'
                ],
            },
        });
        
        // Store client
        this.clients.set(sessionId, client);
        
        // Handle incoming messages
        client.on('message', async (msg) => {
            this._forwardIncomingMessage(sessionId, msg, client);
        });
        
        return client;
    }

    /**
     * Initialize client and get QR code
     */
    async initializeClient(sessionId) {
        return new Promise(async (resolve, reject) => {
            let timeoutId = null;
            let isResolved = false;
            
            try {
                // Check if client already exists and is ready
                if (this.clients.has(sessionId)) {
                    const existingClient = this.clients.get(sessionId);
                    const state = await existingClient.getState().catch(() => null);
                    
                    if (state === 'CONNECTED') {
                        const info = existingClient.info;
                        return resolve({
                            success: true,
                            connected: true,
                            phone_number: info?.wid?.user || '',
                            name: info?.pushname || info?.wid?.user || '',
                            status: 'connected'
                        });
                    }
                    
                    // If exists but not ready, destroy it first
                    try {
                        await existingClient.destroy();
                    } catch (e) {
                        // Ignore destroy errors
                    }
                    this.clients.delete(sessionId);
                }
                
                const client = this.createClient(sessionId);
                
                // Set timeout (2 minutes for puppeteer)
                timeoutId = setTimeout(() => {
                    if (!isResolved) {
                        isResolved = true;
                        client.destroy().catch(() => {});
                        this.clients.delete(sessionId);
                        reject(new Error('Connection timeout. Please try again.'));
                    }
                }, 120000);
                
                // QR Code received
                client.on('qr', async (qr) => {
                    if (!isResolved) {
                        try {
                            const qrCodeData = await qrcode.toDataURL(qr);
                            this.qrCodes.set(sessionId, qrCodeData);
                            
                            if (timeoutId) clearTimeout(timeoutId);
                            isResolved = true;
                            resolve({
                                success: true,
                                qr_code: qrCodeData,
                                status: 'connecting'
                            });
                        } catch (error) {
                            if (!isResolved) {
                                if (timeoutId) clearTimeout(timeoutId);
                                isResolved = true;
                                reject(error);
                            }
                        }
                    }
                });
                
                // Client is ready (authenticated and connected)
                client.on('ready', () => {
                    const info = client.info;
                    console.log('WhatsApp client ready:', {
                        sessionId: sessionId,
                        phone: info?.wid?.user,
                        name: info?.pushname
                    });
                    
                    if (!isResolved) {
                        if (timeoutId) clearTimeout(timeoutId);
                        isResolved = true;
                        resolve({
                            success: true,
                            connected: true,
                            phone_number: info?.wid?.user || '',
                            name: info?.pushname || info?.wid?.user || '',
                            status: 'connected'
                        });
                    }
                });
                
                // Authentication successful
                client.on('authenticated', () => {
                    console.log('WhatsApp client authenticated:', sessionId);
                });
                
                // Authentication failure
                client.on('auth_failure', (msg) => {
                    console.error('WhatsApp auth failure:', sessionId, msg);
                    if (!isResolved) {
                        if (timeoutId) clearTimeout(timeoutId);
                        isResolved = true;
                        this.clients.delete(sessionId);
                        reject(new Error('Authentication failed: ' + msg));
                    }
                });
                
                // Disconnected
                client.on('disconnected', (reason) => {
                    console.log('WhatsApp client disconnected:', sessionId, reason);
                    this.clients.delete(sessionId);
                    this.qrCodes.delete(sessionId);
                    
                    if (!isResolved) {
                        if (timeoutId) clearTimeout(timeoutId);
                        isResolved = true;
                        reject(new Error('Disconnected: ' + reason));
                    }
                });
                
                // Initialize the client
                console.log('Initializing WhatsApp client:', sessionId);
                await client.initialize();
                
            } catch (error) {
                if (timeoutId) clearTimeout(timeoutId);
                if (!isResolved) {
                    isResolved = true;
                    reject(error);
                }
            }
        });
    }

    /**
     * Get client status
     */
    async getClientStatus(sessionId) {
        try {
            if (!this.clients.has(sessionId)) {
                return {
                    success: true,
                    connected: false,
                    status: 'disconnected'
                };
            }
            
            const client = this.clients.get(sessionId);
            const state = await client.getState().catch(() => null);
            
            if (state === 'CONNECTED') {
                const info = client.info;
                return {
                    success: true,
                    connected: true,
                    phone_number: info?.wid?.user || '',
                    name: info?.pushname || info?.wid?.user || '',
                    status: 'connected'
                };
            }
            
            // Check if we have a QR code waiting
            if (this.qrCodes.has(sessionId)) {
                return {
                    success: true,
                    connected: false,
                    qr_code: this.qrCodes.get(sessionId),
                    status: 'connecting'
                };
            }
            
            return {
                success: true,
                connected: false,
                status: 'connecting'
            };
        } catch (error) {
            return {
                success: false,
                connected: false,
                status: 'error',
                error: error.message
            };
        }
    }

    /**
     * Send message
     */
    async sendMessage(sessionId, to, message, type = 'text') {
        if (!this.clients.has(sessionId)) {
            throw new Error('Client session not found. Please connect first.');
        }
        
        const client = this.clients.get(sessionId);
        const state = await client.getState().catch(() => null);
        
        if (state !== 'CONNECTED') {
            throw new Error('Client is not ready. Please connect first.');
        }
        
        // Format phone number
        let phoneNumber = to.replace(/[^0-9]/g, '');
        
        // Ensure correct format for chat ID
        const chatId = phoneNumber.includes('@') ? phoneNumber : `${phoneNumber}@c.us`;
        
        try {
            let result;
            
            if (type === 'text') {
                result = await client.sendMessage(chatId, message);
            } else if (type === 'image') {
                const media = await MessageMedia.fromUrl(message);
                result = await client.sendMessage(chatId, media);
            } else if (type === 'document') {
                const media = await MessageMedia.fromUrl(message);
                result = await client.sendMessage(chatId, media, { sendMediaAsDocument: true });
            } else {
                throw new Error('Unsupported message type: ' + type);
            }
            
            return {
                success: true,
                message_id: result.id?._serialized || result.id?.id || '',
                to: to,
                message: message
            };
        } catch (error) {
            console.error('Send message error:', {
                sessionId,
                to,
                type,
                error: error.message
            });
            
            throw new Error('Failed to send message: ' + error.message);
        }
    }

    /**
     * Disconnect client
     */
    async disconnectClient(sessionId) {
        if (this.clients.has(sessionId)) {
            const client = this.clients.get(sessionId);
            try {
                await client.logout();
            } catch (e) {
                // Ignore logout errors
            }
            try {
                await client.destroy();
            } catch (e) {
                // Ignore destroy errors
            }
            this.clients.delete(sessionId);
            this.qrCodes.delete(sessionId);
            
            // Delete session files
            const sessionPath = path.join(this.sessionStoragePath, `session-${sessionId}`);
            if (fs.existsSync(sessionPath)) {
                fs.rmSync(sessionPath, { recursive: true, force: true });
            }
            
            return { success: true };
        }
        return { success: false, message: 'Client not found' };
    }

    /**
     * Get QR code for existing session
     */
    async getQrCode(sessionId) {
        try {
            // Check if client exists and is ready
            if (this.clients.has(sessionId)) {
                const client = this.clients.get(sessionId);
                const state = await client.getState().catch(() => null);
                
                if (state === 'CONNECTED') {
                    const info = client.info;
                    return {
                        success: true,
                        connected: true,
                        phone_number: info?.wid?.user || '',
                        name: info?.pushname || '',
                        status: 'connected'
                    };
                }
                
                // Return cached QR if available
                if (this.qrCodes.has(sessionId)) {
                    return {
                        success: true,
                        qr_code: this.qrCodes.get(sessionId),
                        status: 'connecting'
                    };
                }
            }
            
            // If not ready, initialize to get QR
            return await this.initializeClient(sessionId);
        } catch (error) {
            throw error;
        }
    }
}

module.exports = WhatsAppClientManager;
