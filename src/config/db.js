
import pg from 'pg';
import { config } from './env.js';

const { Pool } = pg;

export const pool = new Pool({
    ...config.database,

    ssl: config.database.ssl
        ? { rejectUnauthorized: true }
        : false,

    // Connection pool settings
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,

    // Query and transaction safety
    statement_timeout: 30000,
    idle_in_transaction_session_timeout: 30000,

    // PostgreSQL connection identification
    application_name: 'incident-management-api'
});

pool.on('error', (error) => {
    console.error(
        'Unexpected PostgreSQL pool error:',
        error.message
    );
});
