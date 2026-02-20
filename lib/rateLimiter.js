const RATE_LIMIT_WINDOW = 3000;   // 3 seconds window
const MAX_REQUESTS = 5;            // Max 5 requests per window
const CLEANUP_INTERVAL = 5 * 60 * 1000; // 5 minutes
const userRequests = {};

/**
 * Sliding window rate limiter.
 * Allows MAX_REQUESTS within RATE_LIMIT_WINDOW.
 * @param {number|string} userId 
 * @returns {boolean} true if limited (spamming), false if allowed.
 */
const checkRateLimit = (userId) => {
    const now = Date.now();

    if (!userRequests[userId]) {
        userRequests[userId] = [];
    }

    // Remove timestamps outside the window
    userRequests[userId] = userRequests[userId].filter(
        ts => now - ts < RATE_LIMIT_WINDOW
    );

    if (userRequests[userId].length >= MAX_REQUESTS) {
        return true; // Limited
    }

    userRequests[userId].push(now);
    return false; // Allowed
};

// Cleanup stale entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const userId of Object.keys(userRequests)) {
        if (!userRequests[userId] || userRequests[userId].length === 0) {
            delete userRequests[userId];
        } else {
            const latest = userRequests[userId][userRequests[userId].length - 1];
            if (now - latest > CLEANUP_INTERVAL) {
                delete userRequests[userId];
            }
        }
    }
}, CLEANUP_INTERVAL);

module.exports = { checkRateLimit };
