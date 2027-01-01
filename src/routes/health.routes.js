import { Router } from 'express';
import { pool } from '../config/db.js';

const router = Router();

// GET /api/health
router.get('/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');

        res.status(200).json({
            status: 'UP',
            application: 'incident-management-api-node',
            database: 'CONNECTED',
            timestamp: new Date().toISOString()
        });

    } catch (error) {
        console.error('Database health check failed:', error.message);

        res.status(503).json({
            status: 'DEGRADED',
            application: 'incident-management-api-node',
            database: 'DISCONNECTED',
            timestamp: new Date().toISOString()
        });
    }
});

export default router;
