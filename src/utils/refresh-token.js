
import { randomBytes, createHash } from 'node:crypto';

// Generate a cryptographically secure refresh token
export function generateRefreshToken() {
    return randomBytes(64).toString('hex');
}

// Hash refresh token before storing it in PostgreSQL
export function hashRefreshToken(token) {
    return createHash('sha256')
        .update(token)
        .digest('hex');
}
