
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

function getSecret() {
    if (!config.jwt.accessSecret) {
        throw new Error('JWT_ACCESS_SECRET is not configured');
    }

    return config.jwt.accessSecret;
}

// Generate access token
export function generateAccessToken(account) {
    const payload = {
        role: account.role,
        accountType: account.account_type,
        userId: account.user_id ?? null,
        vendorId: account.vendor_id ?? null
    };

    return jwt.sign(payload, getSecret(), {
        subject: String(account.id),
        expiresIn: config.jwt.accessExpiresIn,
        issuer: config.jwt.issuer,
        audience: config.jwt.audience
    });
}

// Verify access token
export function verifyAccessToken(token) {
    return jwt.verify(token, getSecret(), {
        issuer: config.jwt.issuer,
        audience: config.jwt.audience
    });
}
