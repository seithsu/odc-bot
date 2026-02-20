const fs = require('fs');
const path = require('path');

const logPath = 'temp.log';

if (fs.existsSync(logPath)) {
    const stats = fs.statSync(logPath);
    const size = stats.size;
    const readSize = Math.min(2048, size);
    const buffer = Buffer.alloc(readSize);

    const fd = fs.openSync(logPath, 'r');
    fs.readSync(fd, buffer, 0, readSize, size - readSize);
    fs.closeSync(fd);

    console.log(buffer.toString('utf8'));
} else {
    console.log('Log file not found:', logPath);
}
