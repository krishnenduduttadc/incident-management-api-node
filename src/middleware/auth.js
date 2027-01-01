
import { verifyAccessToken } from '../utils/jwt.js';
import { pool } from '../config/db.js';

export async function authenticate(req, res, next) {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            error: 'Authentication required'
        });
    }

    const token = authHeader.substring(7).trim();

    if (!token) {
        return res.status(401).json({
            error: 'Access token is missing'
        });
    }

    try {
        const decoded = verifyAccessToken(token);

        const result = await pool.query(
            `SELECT
                ac.id,
                ac.account_type,
                ac.role,
                ac.user_id,
                ac.vendor_id,
                ac.active,
                u.active AS user_active
             FROM auth_credentials ac
             LEFT JOIN users u ON u.id = ac.user_id
             WHERE ac.id = $1`,
            [decoded.sub]
        );

        if (result.rowCount === 0) {
            return res.status(401).json({
                error: 'Account not found'
            });
        }

        const account = result.rows[0];

        if (
            !account.active ||
            (account.account_type === 'USER' && !account.user_active)
        ) {
            return res.status(401).json({
                error: 'Account is inactive'
            });
        }

        req.auth = {
            credentialId: account.id,
            role: account.role,
            accountType: account.account_type,
            userId: account.user_id,
            vendorId: account.vendor_id
        };

        next();

    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                error: 'Access token expired'
            });
        }

        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                error: 'Invalid access token'
            });
        }

        next(error);
    }
}

export function authorize(...allowedRoles) {
    return (req, res, next) => {
        if (!req.auth) {
            return res.status(401).json({
                error: 'Authentication required'
            });
        }

        if (!allowedRoles.includes(req.auth.role)) {
            return res.status(403).json({
                error: 'You do not have permission to access this resource'
            });
        }

        next();
    };
}
