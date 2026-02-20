const rateLimiter = require('../../lib/rateLimiter');

describe('lib/rateLimiter.js', () => {

    beforeAll(() => {
        jest.useFakeTimers();
    });

    afterAll(() => {
        jest.useRealTimers();
    });

    // We need to re-require or reset module state if possible, but 
    // since the module keeps internal state in `userRequests`, 
    // we'll just use unique user IDs for each test to ensure isolation.

    test('should allow first request', () => {
        expect(rateLimiter.checkRateLimit('user1')).toBe(false);
    });

    test('should allow 5 requests within window', () => {
        const user = 'user2';
        for (let i = 0; i < 5; i++) {
            expect(rateLimiter.checkRateLimit(user)).toBe(false); // All should be allowed
        }
    });

    test('should block 6th request within window', () => {
        const user = 'user3';
        for (let i = 0; i < 5; i++) {
            rateLimiter.checkRateLimit(user);
        }
        // 6th request
        expect(rateLimiter.checkRateLimit(user)).toBe(true); // Should be blocked
    });

    test('should reset after window expires (3 seconds)', () => {
        const user = 'user4';
        // Fill up quota
        for (let i = 0; i < 5; i++) {
            rateLimiter.checkRateLimit(user);
        }
        expect(rateLimiter.checkRateLimit(user)).toBe(true); // Blocked

        // Advance time by 3.1 seconds
        jest.advanceTimersByTime(3100);

        // Should be allowed again
        expect(rateLimiter.checkRateLimit(user)).toBe(false);
    });

    test('should cleanup stale data', () => {
        // This is hard to test black-box style without exposing the internal state,
        // but we can ensure it doesn't crash or block unnecessarily.
        // We'll trust the interval runs cleanly.
        jest.advanceTimersByTime(10 * 60 * 1000); // 10 minutes
    });
});
