
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';

import { config } from './config/env.js';

import masterRoutes from './routes/master.routes.js';
import healthRoutes from './routes/health.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import authRoutes from './routes/auth.routes.js';

const app = express();

if (config.environment === 'production') {
    app.set('trust proxy', 1);
}

app.use(helmet());

app.use(cors({
    origin: config.corsOrigins.length > 0
        ? config.corsOrigins
        : false
}));

app.use(express.json({ limit: '1mb' }));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-8',
    legacyHeaders: false
});

app.use('/api', apiLimiter);

app.use('/api', healthRoutes);
app.use('/api', masterRoutes);
app.use('/api', incidentRoutes);
app.use('/api', authRoutes);

app.use((req, res) => {
    res.status(404).json({
        error: 'API endpoint not found'
    });
});

app.use((error, req, res, next) => {
    console.error('Application error:', error);

    res.status(error.status || 500).json({
        error: 'Internal server error'
    });
});

export default app;
