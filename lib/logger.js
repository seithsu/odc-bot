const fs = require('fs');
const path = require('path');
const CONFIG = require('../config/config');

// --- LOG LEVELS ---
const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };
const currentLevel = LEVELS[CONFIG.logLevel] ?? LEVELS.info;

// --- LOG FILES ---
const BOT_LOG_FILE = CONFIG.botLogFile;
const ERROR_LOG_FILE = CONFIG.logFile;
const OLD_ERROR_LOG = CONFIG.oldLogFile;
// Removed constants and stream cache since PM2 handles file outputs

// --- FORMATTING ---
const getTimestamp = () => {
    const now = new Date();
    const date = now.toLocaleDateString('id-ID', {
        timeZone: 'Asia/Jakarta',
        year: 'numeric', month: '2-digit', day: '2-digit'
    });
    const time = now.toLocaleTimeString('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
        hour12: false
    });
    return `${date} ${time}`;
};

const formatMessage = (level, source, message) => {
    const tag = level.toUpperCase().padEnd(5);
    const src = source ? `[${source}]` : '';
    return `[${getTimestamp()}] [${tag}] ${src} ${message}`;
};

// PM2 natively handles file rotation and streams for console logs. 
// No manual stream management needed here anymore.

// --- CORE LOG FUNCTION ---
const log = (level, source, message, error = null) => {
    const levelNum = LEVELS[level] ?? LEVELS.info;
    if (levelNum < currentLevel) return; // Skip if below threshold

    let fullMessage = message;
    if (error && error.stack) {
        fullMessage += `\n  Error: ${error.message}\n  Stack: ${error.stack.split('\n').slice(0, 3).join('\n  ')}`;
    } else if (error) {
        fullMessage += ` | ${error}`;
    }

    const formatted = formatMessage(level, source, fullMessage);

    // Console output intercepted by PM2
    switch (level) {
        case 'debug': console.log('\x1b[36m%s\x1b[0m', formatted); break;
        case 'info': console.log('\x1b[32m%s\x1b[0m', formatted); break;
        case 'warn': console.warn('\x1b[33m%s\x1b[0m', formatted); break;
        case 'error': console.error('\x1b[31m%s\x1b[0m', formatted); break;
        default: console.log(formatted);
    }
};

// --- PUBLIC API ---
const logger = {
    debug: (source, message) => log('debug', source, message),
    info: (source, message) => log('info', source, message),
    warn: (source, message) => log('warn', source, message),
    error: (source, message, error) => log('error', source, message, error),
};

// --- LEGACY ---
const handleSystemError = (bot, error, source = 'UNCAUGHT_EXCEPTION') => {
    logger.error(source, `CRITICAL: ${error.message}`, error);
    if (CONFIG.ownerChatId && bot) {
        const message = `🚨 *CRITICAL ERROR SYSTEM*\n📂 *Source:* \`${source}\`\n❌ *Error:* \`${error.message}\``;
        bot.sendMessage(CONFIG.ownerChatId, message, { parse_mode: 'Markdown' }).catch(() => { });
    }
};

module.exports = { ...logger, handleSystemError, logError: logger.error };
