
import app from './app.js';
import { config } from './config/env.js';
import { pool } from './config/db.js';

const server = app.listen(config.port, '127.0.0.1', () => {
    console.log(
        `Incident Management API running on port ${config.port}`
    );

    console.log(`Environment: ${config.environment}`);
});

server.on('error', (error) => {
    console.error('HTTP server error:', error);
    process.exit(1);
});

// Prevent multiple shutdown attempts.
let shuttingDown = false;

// Graceful shutdown.
async function shutdown(signal) {
    if (shuttingDown) {
        return;
    }

    shuttingDown = true;

    console.log(`${signal} received. Shutting down...`);

    server.close(async (error) => {
        if (error) {
            console.error('HTTP server shutdown error:', error);
            process.exit(1);
        }

        try {
            await pool.end();

            console.log('HTTP server closed.');
            console.log('Database connections closed.');

            process.exit(0);

        } catch (error) {
            console.error('Shutdown error:', error);
            process.exit(1);
        }
    });

    // Close idle keep-alive connections.
    server.closeIdleConnections();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
