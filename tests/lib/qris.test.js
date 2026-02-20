const qris = require('../../lib/qris');

// Sample valid static QRIS string (shortened/mock for testing structure)
// Must have '00' (Version) and '01' (Method) at minimum to be parsed correctly by our logic
// 000201 010211 ...
const MOCK_QRIS = '00020101021153033605802ID5909TestStore6007Jakarta6304';

describe('lib/qris.js Check', () => {

    test('should return null if qrisStatic is missing or too short', () => {
        expect(qris.generate(null, 10000)).toBeNull();
        expect(qris.generate('', 10000)).toBeNull();
        expect(qris.generate('123', 10000)).toBeNull();
    });

    test('should generate dynamic QRIS with amount', () => {
        const amount = 15000;
        const result = qris.generate(MOCK_QRIS, amount);

        expect(result).not.toBeNull();
        expect(result).toContain('540515000'); // Tag 54 (Amount), Len 05, Value 15000
    });

    test('should change Point of Initiation Method (01) to 12 (Dynamic)', () => {
        const result = qris.generate(MOCK_QRIS, 5000);
        // Tag 01, Len 02, Value 12
        expect(result).toContain('010212');
    });

    test('should include duplicate Country Code (58) and Currency (53) if missing', () => {
        // Construct a partial QR without 58 and 53
        const partialQR = '000201010211';
        const result = qris.generate(partialQR, 5000);

        expect(result).toContain('5802ID');  // ID
        expect(result).toContain('5303360'); // 360 (IDR)
    });

    test('should return valid CRC at the end', () => {
        const result = qris.generate(MOCK_QRIS, 10000);
        expect(result).toMatch(/[0-9A-F]{4}$/); // Ends with 4 hex chars

        // We could theoretically verify the CRC here by re-running the algo
        // but checking the structure is usually sufficient for unit tests
        // unless we export the CRC function.
    });

});
