require('dotenv').config();

module.exports = {
    port: process.env.PORT || 3000,
    nodeEnv: process.env.NODE_ENV || 'development',
    apiToken: process.env.API_TOKEN || '',
    sessionStoragePath: process.env.SESSION_STORAGE_PATH || './sessions',
    /** Laravel webhook URL for incoming messages (auto-reply). e.g. http://127.0.0.1:8000/api/webhooks/whatsapp */
    laravelWebhookUrl: process.env.LARAVEL_WEBHOOK_URL || '',
};

