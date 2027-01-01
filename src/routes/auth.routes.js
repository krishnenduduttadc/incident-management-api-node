
import { Router } from 'express';
import { pool } from '../config/db.js';

import { validate } from '../middleware/validate.js';
// import { verifyPassword } from '../utils/password.js';
import {
    hashPassword,
    verifyPassword
} from '../utils/password.js';
import { generateAccessToken } from '../utils/jwt.js';

import {
    generateRefreshToken,
    hashRefreshToken
} from '../utils/refresh-token.js';
import {
    loginSchema,
    refreshTokenSchema,
    createCredentialSchema,
    updateCredentialStatusSchema
} from '../utils/validation.js';



import { authenticate, authorize } from '../middleware/auth.js';

const router = Router();


// POST /api/auth/login
router.post(
    '/auth/login',
    validate(loginSchema),
    async (req, res, next) => {
        try {
            const { account_type, login_id, password } = req.body;

            const result = await pool.query(
                `SELECT
                    ac.id,
                    ac.account_type,
                    ac.role,
                    ac.user_id,
                    ac.vendor_id,
                    ac.password_hash,
                    ac.active,
                    u.active AS user_active
                 FROM auth_credentials ac
                 LEFT JOIN users u ON u.id = ac.user_id
                 WHERE ac.account_type = $1
                   AND ac.login_id = $2
                 LIMIT 1`,
                [account_type, login_id]
            );

            if (result.rowCount === 0) {
                return res.status(401).json({
                    error: 'Invalid login credentials'
                });
            }

            const account = result.rows[0];

            if (
                !account.active ||
                (account.account_type === 'USER' && !account.user_active)
            ) {
                return res.status(403).json({
                    error: 'Account is inactive'
                });
            }

            const passwordValid = await verifyPassword(
                account.password_hash,
                password
            );

            if (!passwordValid) {
                return res.status(401).json({
                    error: 'Invalid login credentials'
                });
            }

            const accessToken = generateAccessToken(account);

            const refreshToken = generateRefreshToken();
            const refreshTokenHash = hashRefreshToken(refreshToken);

            const refreshExpiresAt = new Date(
                Date.now() + 7 * 24 * 60 * 60 * 1000
            );

            await pool.query(
                `INSERT INTO refresh_tokens (
                    credential_id,
                    token_hash,
                    expires_at
                 )
                 VALUES ($1, $2, $3)`,
                [
                    account.id,
                    refreshTokenHash,
                    refreshExpiresAt
                ]
            );

            return res.status(200).json({
                message: 'Login successful',
                access_token: accessToken,
                refresh_token: refreshToken,
                token_type: 'Bearer',
                expires_in: 900,
                refresh_expires_in: 604800,

                account: {
                    id: account.id,
                    account_type: account.account_type,
                    role: account.role,
                    user_id: account.user_id,
                    vendor_id: account.vendor_id
                }
            });

        } catch (error) {
            next(error);
        }
    }
);


// POST /api/auth/refresh
router.post(
    '/auth/refresh',
    validate(refreshTokenSchema),
    async (req, res, next) => {
        let client;

        try {
            client = await pool.connect();

            const { refresh_token } = req.body;
            const oldTokenHash = hashRefreshToken(refresh_token);

            await client.query('BEGIN');

            // Lock the refresh token row during rotation.
            const tokenResult = await client.query(
                `SELECT
                    rt.id AS refresh_token_id,
                    rt.credential_id,
                    ac.account_type,
                    ac.role,
                    ac.user_id,
                    ac.vendor_id,
                    ac.active,
                    u.active AS user_active
                 FROM refresh_tokens rt
                 JOIN auth_credentials ac
                    ON ac.id = rt.credential_id
                 LEFT JOIN users u
                    ON u.id = ac.user_id
                 WHERE rt.token_hash = $1
                   AND rt.revoked_at IS NULL
                   AND rt.expires_at > CURRENT_TIMESTAMP
                 FOR UPDATE OF rt`,
                [oldTokenHash]
            );

            if (tokenResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(401).json({
                    error: 'Invalid or expired refresh token'
                });
            }

            const account = tokenResult.rows[0];

            if (
                !account.active ||
                (account.account_type === 'USER' && !account.user_active)
            ) {
                await client.query('ROLLBACK');

                return res.status(403).json({
                    error: 'Account is inactive'
                });
            }

            // Revoke the old refresh token.
            await client.query(
                `UPDATE refresh_tokens
                 SET revoked_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [account.refresh_token_id]
            );

            // Generate replacement tokens.
            const newAccessToken = generateAccessToken(account);
            const newRefreshToken = generateRefreshToken();

            const newRefreshTokenHash =
                hashRefreshToken(newRefreshToken);

            const refreshExpiresAt = new Date(
                Date.now() + 7 * 24 * 60 * 60 * 1000
            );

            await client.query(
                `INSERT INTO refresh_tokens (
                    credential_id,
                    token_hash,
                    expires_at
                 )
                 VALUES ($1, $2, $3)`,
                [
                    account.credential_id,
                    newRefreshTokenHash,
                    refreshExpiresAt
                ]
            );

            await client.query('COMMIT');

            return res.status(200).json({
                message: 'Token refreshed successfully',
                access_token: newAccessToken,
                refresh_token: newRefreshToken,
                token_type: 'Bearer',
                expires_in: 900,
                refresh_expires_in: 604800
            });

        } catch (error) {
            if (client) {
                await client.query('ROLLBACK').catch(() => {});
            }

            next(error);

        } finally {
            client?.release();
        }
    }
);


// POST /api/auth/logout
router.post(
    '/auth/logout',
    validate(refreshTokenSchema),
    async (req, res, next) => {
        try {
            const { refresh_token } = req.body;

            const tokenHash = hashRefreshToken(refresh_token);

            const result = await pool.query(
                `UPDATE refresh_tokens
                 SET revoked_at = CURRENT_TIMESTAMP
                 WHERE token_hash = $1
                   AND revoked_at IS NULL
                 RETURNING id`,
                [tokenHash]
            );

            return res.status(200).json({
                message: 'Logout successful',
                revoked: result.rowCount === 1
            });

        } catch (error) {
            next(error);
        }
    }
);


// GET /api/auth/me
router.get(
    '/auth/me',
    authenticate,
    async (req, res, next) => {
        try {
            const result = await pool.query(
                `SELECT
                    ac.id AS credential_id,
                    ac.account_type,
                    ac.role,
                    ac.active,

                    u.id AS user_id,
                    u.userid,
                    u.username,
                    u.email,
                    u.active AS user_active,

                    v.id AS vendor_id,
                    v.vendorid,
                    v.vendordesc

                 FROM auth_credentials ac

                 LEFT JOIN users u
                    ON u.id = ac.user_id

                 LEFT JOIN vendors v
                    ON v.id = ac.vendor_id

                 WHERE ac.id = $1`,
                [req.auth.credentialId]
            );

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Account not found'
                });
            }

            const account = result.rows[0];

            if (
                !account.active ||
                (account.account_type === 'USER' && !account.user_active)
            ) {
                return res.status(403).json({
                    error: 'Account is inactive'
                });
            }

            return res.status(200).json({
                data: account
            });

        } catch (error) {
            next(error);
        }
    }
);

// POST /api/auth/credentials
router.post(
    '/auth/credentials',
    authenticate,
    authorize('ADMIN'),
    validate(createCredentialSchema),
    async (req, res, next) => {
        try {
            const {
                account_type,
                user_id,
                vendor_id,
                login_id,
                password
            } = req.body;

            const role = account_type === 'USER' ? 'USER' : 'VENDOR';

            // Verify the linked account exists.
            if (account_type === 'USER') {
                const result = await pool.query(
                    `SELECT id
                     FROM users
                     WHERE id = $1 AND active = TRUE`,
                    [user_id]
                );

                if (result.rowCount === 0) {
                    return res.status(404).json({
                        error: 'Active user not found'
                    });
                }
            } else {
                const result = await pool.query(
                    `SELECT id
                     FROM vendors
                     WHERE id = $1`,
                    [vendor_id]
                );

                if (result.rowCount === 0) {
                    return res.status(404).json({
                        error: 'Vendor not found'
                    });
                }
            }

            const passwordHash = await hashPassword(password);

            const result = await pool.query(
                `INSERT INTO auth_credentials (
                    account_type,
                    role,
                    user_id,
                    vendor_id,
                    login_id,
                    password_hash,
                    active
                 )
                 VALUES ($1, $2, $3, $4, $5, $6, TRUE)
                 RETURNING
                    id,
                    account_type,
                    role,
                    user_id,
                    vendor_id,
                    login_id,
                    active`,
                [
                    account_type,
                    role,
                    user_id ?? null,
                    vendor_id ?? null,
                    login_id,
                    passwordHash
                ]
            );

            return res.status(201).json({
                message: 'Login credentials created successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Login ID or account already has credentials'
                });
            }

            next(error);
        }
    }
);



// PATCH /api/auth/credentials/:id/status
router.patch(
    '/auth/credentials/:id/status',
    authenticate,
    authorize('ADMIN'),
    validate(updateCredentialStatusSchema),
    async (req, res, next) => {
        const credentialId = Number.parseInt(req.params.id, 10);

        if (!Number.isInteger(credentialId) || credentialId <= 0) {
            return res.status(400).json({
                error: 'Invalid credential ID'
            });
        }

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            const result = await client.query(
                `UPDATE auth_credentials
                 SET active = $1
                 WHERE id = $2
                 RETURNING id, account_type, role, user_id,
                           vendor_id, login_id, active`,
                [req.body.active, credentialId]
            );

            if (result.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Credential not found'
                });
            }

            // Revoke refresh tokens when deactivating.
            if (!req.body.active) {
                await client.query(
                    `UPDATE refresh_tokens
                     SET revoked_at = CURRENT_TIMESTAMP
                     WHERE credential_id = $1
                       AND revoked_at IS NULL`,
                    [credentialId]
                );
            }

            await client.query('COMMIT');

            return res.status(200).json({
                message: req.body.active
                    ? 'Credential activated successfully'
                    : 'Credential deactivated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);

        } finally {
            client.release();
        }
    }
);


export default router;
