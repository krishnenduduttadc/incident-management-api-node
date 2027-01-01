import { Router } from 'express';
import { pool } from '../config/db.js';
import { getPagination } from '../utils/pagination.js';
import { validate } from '../middleware/validate.js';
import {
    incidentTypeSchema,
    incidentStatusSchema,
    updateIncidentTypeSchema,
    updateIncidentStatusSchema,
    userSchema,
    vendorSchema,
    updateUserSchema,
    updateVendorSchema
} from '../utils/validation.js';
import {
    authenticate,
    authorize
} from '../middleware/auth.js';

const router = Router();
router.use(
    ['/incident-statuses', '/incident-types', '/users', '/vendors'],
    authenticate,
    authorize('ADMIN')
);

// GET /api/incident-statuses?page=1&per_page=20
router.get('/incident-statuses', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const result = await pool.query(`
            SELECT id, status_code, status_desc, cr_dt
            FROM incident_status
            ORDER BY id
            LIMIT $1 OFFSET $2
        `, [perPage, offset]);

        const countResult = await pool.query(`
            SELECT COUNT(*)::INTEGER AS total
            FROM incident_status
        `);

        const total = countResult.rows[0].total;

        res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total,
                pages: Math.ceil(total / perPage)
            }
        });

    } catch (error) {
        next(error);
    }
});

// GET /api/incident-types?page=1&per_page=20
router.get('/incident-types', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const result = await pool.query(`
            SELECT id, type_code, incidentdesc, cr_dt
            FROM incident_type
            ORDER BY id
            LIMIT $1 OFFSET $2
        `, [perPage, offset]);

        const countResult = await pool.query(`
            SELECT COUNT(*)::INTEGER AS total
            FROM incident_type
        `);

        const total = countResult.rows[0].total;

        res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total,
                pages: Math.ceil(total / perPage)
            }
        });

    } catch (error) {
        console.error('Incident types error:', error);
        next(error);
    }
});



// POST /api/incident-types
router.post(
    '/incident-types',
    validate(incidentTypeSchema),
    async (req, res, next) => {
        try {
            const { type_code, incidentdesc } = req.body;

            const result = await pool.query(`
                INSERT INTO incident_type (
                    type_code,
                    incidentdesc
                )
                VALUES ($1, $2)
                RETURNING id, type_code, incidentdesc, cr_dt
            `, [type_code, incidentdesc ?? null]);

            res.status(201).json({
                message: 'Incident type created successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Incident type already exists'
                });
            }

            next(error);
        }
    }
);

// POST /api/incident-statuses
router.post(
    '/incident-statuses',
    validate(incidentStatusSchema),
    async (req, res, next) => {
        try {
            const { status_code, status_desc } = req.body;

            const result = await pool.query(`
                INSERT INTO incident_status (
                    status_code,
                    status_desc
                )
                VALUES ($1, $2)
                RETURNING id, status_code, status_desc, cr_dt
            `, [status_code, status_desc ?? null]);

            res.status(201).json({
                message: 'Incident status created successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Incident status already exists'
                });
            }

            next(error);
        }
    }
);



// PUT /api/incident-types/:id
router.put(
    '/incident-types/:id',
    validate(updateIncidentTypeSchema),
    async (req, res, next) => {
        try {
            const { type_code, incidentdesc } = req.body;

            const result = await pool.query(`
                UPDATE incident_type
                SET
                    type_code = COALESCE($1, type_code),
                    incidentdesc = COALESCE($2, incidentdesc)
                WHERE id = $3
                RETURNING id, type_code, incidentdesc, cr_dt
            `, [
                type_code ?? null,
                incidentdesc ?? null,
                req.params.id
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Incident type not found'
                });
            }

            res.status(200).json({
                message: 'Incident type updated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Incident type code already exists'
                });
            }

            next(error);
        }
    }
);

// PUT /api/incident-statuses/:id
router.put(
    '/incident-statuses/:id',
    validate(updateIncidentStatusSchema),
    async (req, res, next) => {
        try {
            const { status_code, status_desc } = req.body;

            const result = await pool.query(`
                UPDATE incident_status
                SET
                    status_code = COALESCE($1, status_code),
                    status_desc = COALESCE($2, status_desc)
                WHERE id = $3
                RETURNING id, status_code, status_desc, cr_dt
            `, [
                status_code ?? null,
                status_desc ?? null,
                req.params.id
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Incident status not found'
                });
            }

            res.status(200).json({
                message: 'Incident status updated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Incident status code already exists'
                });
            }

            next(error);
        }
    }
);



// DELETE /api/incident-types/:id
router.delete('/incident-types/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid incident type ID'
            });
        }

        const result = await pool.query(`
            DELETE FROM incident_type
            WHERE id = $1
            RETURNING id
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Incident type not found'
            });
        }

        res.status(200).json({
            message: 'Incident type deleted successfully',
            id: result.rows[0].id
        });

    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'Cannot delete incident type because it is being used by an incident'
            });
        }

        next(error);
    }
});




// DELETE /api/incident-statuses/:id
router.delete('/incident-statuses/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid incident status ID'
            });
        }

        const result = await pool.query(`
            DELETE FROM incident_status
            WHERE id = $1
            RETURNING id
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Incident status not found'
            });
        }

        res.status(200).json({
            message: 'Incident status deleted successfully',
            id: result.rows[0].id
        });

    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'Cannot delete incident status because it is being used'
            });
        }

        next(error);
    }
});


// GET /api/users?page=1&per_page=20
router.get('/users', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const result = await pool.query(`
            SELECT
                id,
                userid,
                username,
                email,
                active,
                cr_dt
            FROM users
            ORDER BY id
            LIMIT $1 OFFSET $2
        `, [perPage, offset]);

        const countResult = await pool.query(`
            SELECT COUNT(*)::INTEGER AS total
            FROM users
        `);

        const total = countResult.rows[0].total;

        res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total,
                pages: Math.ceil(total / perPage)
            }
        });

    } catch (error) {
        next(error);
    }
});

// GET /api/vendors?page=1&per_page=20
router.get('/vendors', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const result = await pool.query(`
            SELECT
                id,
                vendorid,
                vendordesc,
                cr_dt
            FROM vendors
            ORDER BY id
            LIMIT $1 OFFSET $2
        `, [perPage, offset]);

        const countResult = await pool.query(`
            SELECT COUNT(*)::INTEGER AS total
            FROM vendors
        `);

        const total = countResult.rows[0].total;

        res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total,
                pages: Math.ceil(total / perPage)
            }
        });

    } catch (error) {
        next(error);
    }
});

// POST /api/users
router.post('/users', validate(userSchema), async (req, res, next) => {
    try {
        const { userid, username, email, active } = req.body;

        const result = await pool.query(`
            INSERT INTO users (
                userid,
                username,
                email,
                active
            )
            VALUES ($1, $2, $3, $4)
            RETURNING id, userid, username, email, active, cr_dt
        `, [userid, username, email ?? null, active]);

        res.status(201).json({
            message: 'User created successfully',
            data: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                error: 'User ID already exists'
            });
        }

        next(error);
    }
});

// POST /api/vendors
router.post('/vendors', validate(vendorSchema), async (req, res, next) => {
    try {
        const { vendorid, vendordesc } = req.body;

        const result = await pool.query(`
            INSERT INTO vendors (
                vendorid,
                vendordesc
            )
            VALUES ($1, $2)
            RETURNING id, vendorid, vendordesc, cr_dt
        `, [vendorid, vendordesc]);

        res.status(201).json({
            message: 'Vendor created successfully',
            data: result.rows[0]
        });

    } catch (error) {
        if (error.code === '23505') {
            return res.status(409).json({
                error: 'Vendor ID already exists'
            });
        }

        next(error);
    }
});

// PUT /api/users/:id
router.put(
    '/users/:id',
    validate(updateUserSchema),
    async (req, res, next) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid user ID'
                });
            }

            const { userid, username, email, active } = req.body;

            const result = await pool.query(`
                UPDATE users
                SET
                    userid = COALESCE($1, userid),
                    username = COALESCE($2, username),
                    email = COALESCE($3, email),
                    active = COALESCE($4, active)
                WHERE id = $5
                RETURNING id, userid, username, email, active, cr_dt
            `, [
                userid ?? null,
                username ?? null,
                email ?? null,
                active ?? null,
                id
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'User not found'
                });
            }

            res.status(200).json({
                message: 'User updated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'User ID already exists'
                });
            }

            next(error);
        }
    }
);

// PUT /api/vendors/:id
router.put(
    '/vendors/:id',
    validate(updateVendorSchema),
    async (req, res, next) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid vendor ID'
                });
            }

            const { vendorid, vendordesc } = req.body;

            const result = await pool.query(`
                UPDATE vendors
                SET
                    vendorid = COALESCE($1, vendorid),
                    vendordesc = COALESCE($2, vendordesc)
                WHERE id = $3
                RETURNING id, vendorid, vendordesc, cr_dt
            `, [
                vendorid ?? null,
                vendordesc ?? null,
                id
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Vendor not found'
                });
            }

            res.status(200).json({
                message: 'Vendor updated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    error: 'Vendor ID already exists'
                });
            }

            next(error);
        }
    }
);

// DELETE /api/users/:id
router.delete('/users/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid user ID'
            });
        }

        const result = await pool.query(`
            DELETE FROM users
            WHERE id = $1
            RETURNING id
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'User not found'
            });
        }

        res.status(200).json({
            message: 'User deleted successfully',
            id: result.rows[0].id
        });

    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'Cannot delete user because the user is referenced by another record'
            });
        }

        next(error);
    }
});

// DELETE /api/vendors/:id
router.delete('/vendors/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid vendor ID'
            });
        }

        const result = await pool.query(`
            DELETE FROM vendors
            WHERE id = $1
            RETURNING id
        `, [id]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Vendor not found'
            });
        }

        res.status(200).json({
            message: 'Vendor deleted successfully',
            id: result.rows[0].id
        });

    } catch (error) {
        if (error.code === '23503') {
            return res.status(409).json({
                error: 'Cannot delete vendor because the vendor is referenced by another record'
            });
        }

        next(error);
    }
});

export default router;