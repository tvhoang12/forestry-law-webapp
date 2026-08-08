"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sql = exports.apiKeys = exports.jwtSecret = exports.poolPromise = exports.sqlConfig = exports.loadCredentials = void 0;
const sql = require("mssql");
exports.sql = sql;
const fs = require("fs");
const path = require("path");
const loadCredentials = () => {
    try {
        let filePath = path.join(__dirname, '../../credential.json');
        if (!fs.existsSync(filePath)) {
            filePath = path.join(process.cwd(), 'credential.json');
        }
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(fileContent);
    }
    catch (error) {
        console.error('Error loading credential.json:', error.message);
        return null;
    }
};
exports.loadCredentials = loadCredentials;
const credentials = (0, exports.loadCredentials)();
exports.sqlConfig = credentials?.database || {
    server: 'localhost',
    user: 'sa',
    password: '',
    database: 'master',
    options: {
        encrypt: true,
        trustServerCertificate: true,
    },
};
exports.poolPromise = new sql.ConnectionPool(exports.sqlConfig)
    .connect()
    .then((pool) => {
    console.log('Connected to SQL Server successfully.');
    return pool;
})
    .catch((err) => {
    console.error('SQL Server Connection Failed! Error: ', err.message);
    return null;
});
exports.jwtSecret = credentials?.jwt?.secret || 'default_secret';
exports.apiKeys = credentials?.apiKeys || {};
//# sourceMappingURL=database.provider.js.map