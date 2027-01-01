import { pool } from '../config/db.js';
import { hashPassword } from '../utils/password.js';

async function createAdmin() {
    const userId = Number(process.env.ADMIN_USER_ID);
    const loginId = process.env.ADMIN_LOGIN_ID;
    const password = process.env.ADMIN_PASSWORD;

    if (!userId || !loginId || !password) {
        throw new Error(
            'ADMIN_USER_ID, ADMIN_LOGIN_ID and ADMIN_PASSWORD are required'
        );
    }

    if (password.length < 12) {
        throw new Error('Admin password must be at least 12 characters');
    }

    const userResult = await pool.query(
        `SELECT id, active
         FROM users
         WHERE id = $1`,
        [userId]
    );

    if (userResult.rowCount === 0) {
        throw new Error('Admin user does not exist in users table');
    }

    if (!userResult.rows[0].active) {
        throw new Error('Admin user is inactive');
    }

    const passwordHash = await hashPassword(password);

    await pool.query(
        `INSERT INTO auth_credentials (
            account_type,
            role,
            user_id,
            vendor_id,
            login_id,
            password_hash,
            active
         )
         VALUES ('USER', 'ADMIN', $1, NULL, $2, $3, TRUE)`,
        [userId, loginId, passwordHash]
    );

    console.log('ADMIN account created successfully');
}

createAdmin()
    .catch(error => {
        console.error('Admin creation failed:', error.message);
        process.exitCode = 1;
    })
    .finally(async () => {
        await pool.end();
    });