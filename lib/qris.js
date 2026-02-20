/**
 * QRIS Dynamic Generator (Robust TLV Parser Version)
 * Mengubah QRIS Statis menjadi Dinamis dengan parsing TLV (Tag-Length-Value).
 * Support standar QRIS (EMVCo).
 */
const log = require('./logger');

// --- CRC16 IMPLEMENTATION (CCITT-FALSE) ---
function convertCRC16(str) {
    let crc = 0xFFFF;
    const strlen = str.length;

    for (let c = 0; c < strlen; c++) {
        crc ^= str.charCodeAt(c) << 8;
        for (let i = 0; i < 8; i++) {
            if (crc & 0x8000) {
                crc = (crc << 1) ^ 0x1021;
            } else {
                crc = crc << 1;
            }
            crc = crc & 0xFFFF; // Keep 16-bit
        }
    }

    let hex = crc.toString(16).toUpperCase();
    return hex.padStart(4, '0');
}

// --- TLV PARSER ---
function parseTLV(qrisStr) {
    const tags = new Map();
    let i = 0;
    while (i < qrisStr.length) {
        if (i + 4 > qrisStr.length) break; // Safety break
        const id = qrisStr.substring(i, i + 2);
        const lenStr = qrisStr.substring(i + 2, i + 4);
        const len = parseInt(lenStr, 10);

        if (isNaN(len)) break; // Corrupt string

        const valStart = i + 4;
        const valEnd = valStart + len;

        if (valEnd > qrisStr.length) break; // Parsing error

        const value = qrisStr.substring(valStart, valEnd);
        tags.set(id, value);

        i = valEnd;
    }
    return tags;
}

// --- GENERATOR ---
function generate(qrisStatic, amount) {
    try {
        if (!qrisStatic || qrisStatic.length < 10) return null;

        // 1. Parse Existing QRIS
        // Remove CRC (Tag 63) from parsing if it exists at the end, 
        // essentially we will reconstruct it anyway.
        // But parseTLV handles it gracefully (just adds tag 63).
        const tags = parseTLV(qrisStatic);

        // 2. Validate essential tags
        if (!tags.has('00')) return null; // Payload Format Indicator

        // 3. Set Point of Initiation Method (Tag 01)
        // 11 = Static, 12 = Dynamic
        // We change it to 12 if we inject amount
        tags.set('01', '12');

        // 4. Inject Amount (Tag 54)
        // Format: Text string of amount (e.g. "15000")
        const amountStr = amount.toString();
        tags.set('54', amountStr);

        // 5. Ensure Country Code (Tag 58) - ID
        if (!tags.has('58')) {
            tags.set('58', 'ID');
        }

        // 6. Ensure Currency (Tag 53) - 360 (IDR)
        if (!tags.has('53')) {
            tags.set('53', '360');
        }

        // 7. Remove existing CRC (Tag 63) to recalculate
        tags.delete('63');

        // 8. Serialize
        // Order matters for some banks? EMVCo says tag order shouldn't matter 
        // but '00' must be first and '63' last.
        // We'll sort keys to be safe (00, 01, ... 63)
        const sortedKeys = Array.from(tags.keys()).sort();

        let rawBody = '';
        for (const key of sortedKeys) {
            const val = tags.get(key);
            const len = val.length.toString().padStart(2, '0');
            rawBody += `${key}${len}${val}`;
        }

        // 9. Append CRC Tag (63 + 04)
        rawBody += '6304';

        // 10. Calculate CRC
        const crc = convertCRC16(rawBody);

        return rawBody + crc;

    } catch (error) {
        log.error('qris', 'QRIS gen error', error);
        return null;
    }
}

module.exports = { generate };
