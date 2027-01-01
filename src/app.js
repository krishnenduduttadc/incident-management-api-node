
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import masterRoutes from './routes/master.routes.js';
import healthRoutes from './routes/health.routes.js';
import incidentRoutes from './routes/incident.routes.js';
import authRoutes from './routes/auth.routes.js';
import { config } from './config/env.js';


const app = express();
app.use(cors({
    origin: config.corsOrigins.length > 0
        ? config.corsOrigins
        : false
}));

// Required when running behind Nginx in production.
if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
}

// Security headers.
app.use(helmet());

// CORS configuration.
const allowedOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',').map(origin => origin.trim())
    : [];

app.use(cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false
}));

// Parse JSON request bodies.
app.use(express.json({ limit: '1mb' }));

// API rate limiting.
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 200,
    standardHeaders: 'draft-8',
    legacyHeaders: false
});

app.use('/api', apiLimiter);

// Register API routes.
app.use('/api', healthRoutes);
app.use('/api', masterRoutes);
app.use('/api', incidentRoutes);
app.use('/api', authRoutes);

// Unknown endpoint.
app.use((req, res) => {
    res.status(404).json({
        error: 'API endpoint not found'
    });
});

// Global error handler.
app.use((error, req, res, next) => {
    console.error('Application error:', error);

    res.status(error.status || 500).json({
        error: 'Internal server error'
    });
});

export default app;
