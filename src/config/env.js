
import dotenv from 'dotenv';

const environment = process.env.NODE_ENV || 'development';

const envFile = `.env.${environment}`;

const result = dotenv.config({ path: envFile });

if (result.error && environment !== 'production') {
    console.warn(`Environment file not found: ${envFile}`);
}

export const config = {
    environment,

    port: Number(process.env.PORT || 5000),

    corsOrigins: process.env.CORS_ORIGIN
        ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim())
        : [],

    jwt: {
        accessSecret: process.env.JWT_ACCESS_SECRET,
        accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '15m',
        issuer: process.env.JWT_ISSUER || 'incident-management-api',
        audience: process.env.JWT_AUDIENCE || 'incident-management-client'
    },

    database: {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true'
    }
};

if (!Number.isInteger(config.port) || config.port <= 0 || config.port > 65535) {
    throw new Error('Invalid PORT configuration');
}

if (!config.jwt.accessSecret || config.jwt.accessSecret.length < 32) {
    throw new Error('JWT_ACCESS_SECRET must contain at least 32 characters');
}

for (const key of ['host', 'database', 'user', 'password']) {
    if (!config.database[key]) {
        throw new Error(`DB_${key.toUpperCase()} is not configured`);
    }
}

if (environment === 'production' && !process.env.CORS_ORIGIN) {
    throw new Error('CORS_ORIGIN must be configured in production');
}
