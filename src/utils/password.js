
import argon2 from 'argon2';

// Hash a password before storing it in PostgreSQL
export async function hashPassword(password) {
    return argon2.hash(password, {
        type: argon2.argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1
    });
}

// Verify a password during login
export async function verifyPassword(passwordHash, password) {
    try {
        return await argon2.verify(passwordHash, password);
    } catch {
        return false;
    }
}
