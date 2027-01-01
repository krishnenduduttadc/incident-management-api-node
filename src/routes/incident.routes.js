
import { Router } from 'express';

import { pool } from '../config/db.js';
import { getPagination } from '../utils/pagination.js';

import {
    authenticate,
    authorize
} from '../middleware/auth.js';

import { validate } from '../middleware/validate.js';


import {
    createIncidentSchema,
    updateIncidentSchema,
    assignIncidentSchema,
    changeIncidentStatusSchema
} from '../utils/validation.js';

const router = Router();

// All incident endpoints require authentication
router.use(
    ['/incidents', '/incident-mappings', '/incident-history'],
    authenticate,
    authorize('ADMIN', 'USER', 'VENDOR')
);


// =====================================================
// GET /api/incidents?page=1&per_page=20&priority=HIGH
// =====================================================

router.get('/incidents', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const priority = req.query.priority
            ? String(req.query.priority).toUpperCase()
            : null;

        const allowedPriorities = [
            'LOW',
            'MEDIUM',
            'HIGH',
            'CRITICAL'
        ];

        if (priority && !allowedPriorities.includes(priority)) {
            return res.status(400).json({
                error: 'Invalid priority',
                allowed_values: allowedPriorities
            });
        }

        const result = await pool.query(`
            SELECT
                i.id,
                i.incidentsubject,
                i.incidentdesc,
                i.created_by,
                i.incident_type_id,
                it.type_code AS incident_type_code,
                i.priority,
                i.cr_dt,
                i.updated_dt,

                CASE
                    WHEN im.id IS NULL THEN NULL
                    ELSE jsonb_build_object(
                        'id', im.id,
                        'user_id', im.user_id,
                        'userid', u.userid,
                        'username', u.username,
                        'vendor_id', im.vendor_id,
                        'vendorid', v.vendorid,
                        'vendordesc', v.vendordesc,
                        'status_id', im.incident_status_id,
                        'status_code', s.status_code,
                        'status_desc', s.status_desc,
                        'assigned_by', im.assigned_by,
                        'assigned_at', im.assigned_at,
                        'updated_at', im.updated_at
                    )
                END AS assignment

            FROM incident i

            LEFT JOIN incident_type it
                ON it.id = i.incident_type_id

            LEFT JOIN incident_mapping im
                ON im.incident_id = i.id

            LEFT JOIN users u
                ON u.id = im.user_id

            LEFT JOIN vendors v
                ON v.id = im.vendor_id

            LEFT JOIN incident_status s
                ON s.id = im.incident_status_id

            WHERE
                i.archived_at IS NULL

                AND (
                    $1::VARCHAR IS NULL
                    OR i.priority = $1
                )

                AND (
                    $2 = 'ADMIN'

                    OR (
                        $2 = 'USER'
                        AND (
                            i.created_by = $3
                            OR im.user_id = $3
                        )
                    )

                    OR (
                        $2 = 'VENDOR'
                        AND im.vendor_id = $4
                    )
                )

            ORDER BY i.id DESC

            LIMIT $5 OFFSET $6
        `, [
            priority,
            req.auth.role,
            req.auth.userId,
            req.auth.vendorId,
            perPage,
            offset
        ]);

        // Count only visible, non-archived incidents
        const countResult = await pool.query(`
            SELECT COUNT(*)::INTEGER AS total

            FROM incident i

            LEFT JOIN incident_mapping im
                ON im.incident_id = i.id

            WHERE
                i.archived_at IS NULL

                AND (
                    $1::VARCHAR IS NULL
                    OR i.priority = $1
                )

                AND (
                    $2 = 'ADMIN'

                    OR (
                        $2 = 'USER'
                        AND (
                            i.created_by = $3
                            OR im.user_id = $3
                        )
                    )

                    OR (
                        $2 = 'VENDOR'
                        AND im.vendor_id = $4
                    )
                )
        `, [
            priority,
            req.auth.role,
            req.auth.userId,
            req.auth.vendorId
        ]);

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


// =====================================================
// GET /api/incidents/:id
// =====================================================

router.get('/incidents/:id', async (req, res, next) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isSafeInteger(id) || id <= 0) {
            return res.status(400).json({
                error: 'Invalid incident ID'
            });
        }

        const result = await pool.query(`
            SELECT
                i.id,
                i.incidentsubject,
                i.incidentdesc,

                i.created_by,
                creator.userid AS created_by_userid,
                creator.username AS created_by_username,

                i.incident_type_id,
                it.type_code AS incident_type_code,
                it.incidentdesc AS incident_type_desc,

                i.priority,
                i.cr_dt,
                i.updated_dt,

                CASE
                    WHEN im.id IS NULL THEN NULL
                    ELSE jsonb_build_object(
                        'id', im.id,
                        'user_id', im.user_id,
                        'userid', u.userid,
                        'username', u.username,
                        'vendor_id', im.vendor_id,
                        'vendorid', v.vendorid,
                        'vendordesc', v.vendordesc,
                        'status_id', im.incident_status_id,
                        'status_code', s.status_code,
                        'status_desc', s.status_desc,
                        'assigned_by', im.assigned_by,
                        'assigned_at', im.assigned_at,
                        'updated_at', im.updated_at
                    )
                END AS assignment

            FROM incident i

            LEFT JOIN users creator
                ON creator.id = i.created_by

            LEFT JOIN incident_type it
                ON it.id = i.incident_type_id

            LEFT JOIN incident_mapping im
                ON im.incident_id = i.id

            LEFT JOIN users u
                ON u.id = im.user_id

            LEFT JOIN vendors v
                ON v.id = im.vendor_id

            LEFT JOIN incident_status s
                ON s.id = im.incident_status_id

            WHERE
                i.id = $1
                AND i.archived_at IS NULL

                AND (
                    $2 = 'ADMIN'

                    OR (
                        $2 = 'USER'
                        AND (
                            i.created_by = $3
                            OR im.user_id = $3
                        )
                    )

                    OR (
                        $2 = 'VENDOR'
                        AND im.vendor_id = $4
                    )
                )
        `, [
            id,
            req.auth.role,
            req.auth.userId,
            req.auth.vendorId
        ]);

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Incident not found'
            });
        }

        res.status(200).json({
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
});


// =====================================================
// POST /api/incidents
// =====================================================

router.post(
    '/incidents',
    authorize('ADMIN', 'USER'),
    validate(createIncidentSchema),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            const {
                incidentsubject,
                incidentdesc,
                incident_type_id,
                priority,
                initial_status_id
            } = req.body;

            // Creator identity comes from JWT
            const createdBy = req.auth.userId;

            await client.query('BEGIN');

            // 1. Create incident
            const incidentResult = await client.query(`
                INSERT INTO incident (
                    incidentsubject,
                    incidentdesc,
                    created_by,
                    incident_type_id,
                    priority
                )
                VALUES ($1, $2, $3, $4, $5)
                RETURNING *
            `, [
                incidentsubject,
                incidentdesc ?? null,
                createdBy,
                incident_type_id ?? null,
                priority
            ]);

            const incident = incidentResult.rows[0];

            // 2. Create initial mapping
            const mappingResult = await client.query(`
                INSERT INTO incident_mapping (
                    incident_id,
                    user_id,
                    vendor_id,
                    incident_status_id
                )
                VALUES ($1, NULL, NULL, $2)
                RETURNING *
            `, [
                incident.id,
                initial_status_id
            ]);

            const mapping = mappingResult.rows[0];

            // 3. Record creation in history
            await client.query(`
                INSERT INTO incident_history (
                    incident_id,
                    mapping_id,
                    action,
                    old_status_id,
                    new_status_id,
                    changed_by_user_id
                )
                VALUES ($1, $2, 'CREATED', NULL, $3, $4)
            `, [
                incident.id,
                mapping.id,
                initial_status_id,
                createdBy
            ]);

            await client.query('COMMIT');

            res.status(201).json({
                message: 'Incident created successfully',
                data: {
                    ...incident,
                    assignment: mapping
                }
            });

               } catch (error) {
            await client.query('ROLLBACK').catch(() => {});

            // Handle foreign-key constraint violations
            if (error.code === '23503') {

                if (error.constraint === 'incident_incident_type_id_fkey') {
                    return res.status(400).json({
                        error: 'Invalid incident type',
                        details: [{
                            field: 'incident_type_id',
                            message: 'Incident type does not exist'
                        }]
                    });
                }

                if (error.constraint === 'incident_mapping_incident_status_id_fkey') {
                    return res.status(400).json({
                        error: 'Invalid incident status',
                        details: [{
                            field: 'initial_status_id',
                            message: 'Incident status does not exist'
                        }]
                    });
                }
            }

            next(error);

        } finally {
            client.release();
        }
    }
);


// =====================================================
// PUT /api/incidents/:id
// =====================================================

router.put(
    '/incidents/:id',
    authorize('ADMIN', 'USER'),
    validate(updateIncidentSchema),
    async (req, res, next) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid incident ID'
                });
            }

            const {
                incidentsubject,
                incidentdesc,
                incident_type_id,
                priority
            } = req.body;

            const isAdmin = req.auth.role === 'ADMIN';

            const result = await pool.query(`
                UPDATE incident

                SET
                    incidentsubject = CASE
                        WHEN $1::BOOLEAN THEN $2
                        ELSE incidentsubject
                    END,

                    incidentdesc = CASE
                        WHEN $3::BOOLEAN THEN $4
                        ELSE incidentdesc
                    END,

                    incident_type_id = CASE
                        WHEN $5::BOOLEAN THEN $6
                        ELSE incident_type_id
                    END,

                    priority = CASE
                        WHEN $7::BOOLEAN THEN $8
                        ELSE priority
                    END,

                    updated_dt = CURRENT_TIMESTAMP

                WHERE
                    id = $9
                    AND archived_at IS NULL

                    AND (
                        $10::BOOLEAN = TRUE
                        OR created_by = $11
                    )

                RETURNING *
            `, [
                incidentsubject !== undefined,
                incidentsubject ?? null,

                incidentdesc !== undefined,
                incidentdesc ?? null,

                incident_type_id !== undefined,
                incident_type_id ?? null,

                priority !== undefined,
                priority ?? null,

                id,
                isAdmin,
                req.auth.userId
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            res.status(200).json({
                message: 'Incident updated successfully',
                data: result.rows[0]
            });

        } catch (error) {
            next(error);
        }
    }
);


// =====================================================
// DELETE /api/incidents/:id
// Archive incident instead of physical deletion
// =====================================================

router.delete(
    '/incidents/:id',
    authorize('ADMIN', 'USER'),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid incident ID'
                });
            }

            await client.query('BEGIN');

            // 1. Find and lock active incident
            const incidentResult = await client.query(`
                SELECT id, created_by
                FROM incident
                WHERE id = $1
                  AND archived_at IS NULL
                FOR UPDATE
            `, [id]);

            if (incidentResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            const incident = incidentResult.rows[0];

            // USER can archive only incidents they created.
            // ADMIN can archive any incident.
            if (
                req.auth.role !== 'ADMIN' &&
                Number(incident.created_by) !== Number(req.auth.userId)
            ) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            // 2. Find the existing mapping
            const mappingResult = await client.query(`
                SELECT id
                FROM incident_mapping
                WHERE incident_id = $1
            `, [id]);

            const mappingId = mappingResult.rows[0]?.id ?? null;

            // 3. Archive incident
            await client.query(`
                UPDATE incident
                SET
                    archived_at = CURRENT_TIMESTAMP,
                    updated_dt = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [id]);

            // 4. Record archive action in audit history
            await client.query(`
                INSERT INTO incident_history (
                    incident_id,
                    mapping_id,
                    action,
                    changed_by_user_id,
                    comments
                )
                VALUES ($1, $2, 'ARCHIVED', $3, $4)
            `, [
                id,
                mappingId,
                req.auth.userId,
                'Incident archived'
            ]);

            await client.query('COMMIT');

            res.status(200).json({
                message: 'Incident archived successfully',
                incident_id: id
            });

        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);

        } finally {
            client.release();
        }
    }
);


// =====================================================
// GET /api/incidents/:id/assignment
// =====================================================

router.get(
    '/incidents/:id/assignment',
    async (req, res, next) => {
        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid incident ID'
                });
            }

            const result = await pool.query(`
                SELECT
                    im.id AS mapping_id,
                    im.incident_id,

                    im.user_id,
                    u.userid,
                    u.username,
                    u.email,

                    im.vendor_id,
                    v.vendorid,
                    v.vendordesc,

                    im.incident_status_id,
                    s.status_code,
                    s.status_desc,

                    im.assigned_by,
                    assigned_user.userid AS assigned_by_userid,
                    assigned_user.username AS assigned_by_username,

                    im.assigned_at,
                    im.updated_at

                FROM incident i

                INNER JOIN incident_mapping im
                    ON im.incident_id = i.id

                LEFT JOIN users u
                    ON u.id = im.user_id

                LEFT JOIN vendors v
                    ON v.id = im.vendor_id

                LEFT JOIN incident_status s
                    ON s.id = im.incident_status_id

                LEFT JOIN users assigned_user
                    ON assigned_user.id = im.assigned_by

                WHERE
                    i.id = $1
                    AND i.archived_at IS NULL

                    AND (
                        $2 = 'ADMIN'

                        OR (
                            $2 = 'USER'
                            AND (
                                i.created_by = $3
                                OR im.user_id = $3
                            )
                        )

                        OR (
                            $2 = 'VENDOR'
                            AND im.vendor_id = $4
                        )
                    )
            `, [
                id,
                req.auth.role,
                req.auth.userId,
                req.auth.vendorId
            ]);

            if (result.rowCount === 0) {
                return res.status(404).json({
                    error: 'Incident or assignment not found'
                });
            }

            res.status(200).json({
                data: result.rows[0]
            });

        } catch (error) {
            next(error);
        }
    }
);


 // =====================================================
// PUT /api/incidents/:id/assignment
// =====================================================

router.put(
    '/incidents/:id/assignment',
    authorize('ADMIN', 'USER'),
    validate(assignIncidentSchema),
    async (req, res, next) => {
        const client = await pool.connect();

        try {
            const id = Number(req.params.id);

            if (!Number.isSafeInteger(id) || id <= 0) {
                return res.status(400).json({
                    error: 'Invalid incident ID'
                });
            }

            const { user_id, vendor_id } = req.body;

            // Administrator identity comes from JWT
            const assignedBy = req.auth.userId;

            await client.query('BEGIN');

            // 1. Lock the incident and verify it is active
            const incidentResult = await client.query(`
                SELECT id
                FROM incident
                WHERE id = $1
                  AND archived_at IS NULL
                FOR UPDATE
            `, [id]);

            if (incidentResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            // 2. Verify assignment target
            if (user_id !== undefined) {
                const userResult = await client.query(`
                    SELECT id
                    FROM users
                    WHERE id = $1
                      AND active = TRUE
                `, [user_id]);

                if (userResult.rowCount === 0) {
                    await client.query('ROLLBACK');

                    return res.status(404).json({
                        error: 'Active user not found'
                    });
                }
            }

            if (vendor_id !== undefined) {
                const vendorResult = await client.query(`
                    SELECT id
                    FROM vendors
                    WHERE id = $1
                `, [vendor_id]);

                if (vendorResult.rowCount === 0) {
                    await client.query('ROLLBACK');

                    return res.status(404).json({
                        error: 'Vendor not found'
                    });
                }
            }

            // 3. Get current assignment
            const mappingResult = await client.query(`
                SELECT *
                FROM incident_mapping
                WHERE incident_id = $1
                FOR UPDATE
            `, [id]);

            if (mappingResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: 'Incident mapping not found'
                });
            }

            const oldMapping = mappingResult.rows[0];

            const action =
                oldMapping.user_id === null &&
                oldMapping.vendor_id === null
                    ? 'ASSIGNED'
                    : 'REASSIGNED';

            // 4. Update assignment
            const updateResult = await client.query(`
                UPDATE incident_mapping
                SET
                    user_id = $1,
                    vendor_id = $2,
                    assigned_by = $3,
                    assigned_at = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE incident_id = $4
                RETURNING *
            `, [
                user_id ?? null,
                vendor_id ?? null,
                assignedBy,
                id
            ]);

            const newMapping = updateResult.rows[0];

            // 5. Record assignment history
            await client.query(`
                INSERT INTO incident_history (
                    incident_id,
                    mapping_id,
                    action,
                    old_user_id,
                    new_user_id,
                    old_vendor_id,
                    new_vendor_id,
                    changed_by_user_id,
                    comments
                )
                VALUES (
                    $1, $2, $3, $4, $5, $6, $7, $8, $9
                )
            `, [
                id,
                newMapping.id,
                action,
                oldMapping.user_id,
                newMapping.user_id,
                oldMapping.vendor_id,
                newMapping.vendor_id,
                assignedBy,
                action === 'ASSIGNED'
                    ? 'Incident assigned'
                    : 'Incident reassigned'
            ]);

            await client.query('COMMIT');

            res.status(200).json({
                message: `Incident ${action.toLowerCase()} successfully`,
                data: newMapping
            });

        } catch (error) {
            await client.query('ROLLBACK').catch(() => {});
            next(error);

        } finally {
            client.release();
        }
    }
);


router.delete(
    '/incidents/:id/assignment',
    authorize('ADMIN'),
    async (req, res, next) => {
        const incidentId = Number.parseInt(req.params.id, 10);

        if (!Number.isInteger(incidentId) || incidentId <= 0) {
            return res.status(400).json({
                error: 'Invalid incident ID'
            });
        }

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            // Lock the incident.
            const incidentResult = await client.query(
                `SELECT id
                 FROM incident
                 WHERE id = $1
                   AND archived_at IS NULL
                 FOR UPDATE`,
                [incidentId]
            );

            if (incidentResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            // Lock the current assignment.
            const mappingResult = await client.query(
                `SELECT id, user_id, vendor_id
                 FROM incident_mapping
                 WHERE incident_id = $1
                 FOR UPDATE`,
                [incidentId]
            );

            if (mappingResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident assignment not found'
                });
            }

            const mapping = mappingResult.rows[0];

            if (mapping.user_id === null && mapping.vendor_id === null) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: 'Incident is not currently assigned'
                });
            }

            // Remove the current assignment.
            await client.query(
                `UPDATE incident_mapping
                 SET user_id = NULL,
                     vendor_id = NULL,
                     assigned_by = NULL,
                     assigned_at = NULL,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $1`,
                [mapping.id]
            );

            // Record the unassignment in history.
            await client.query(
                `INSERT INTO incident_history (
                    incident_id,
                    mapping_id,
                    action,
                    old_user_id,
                    new_user_id,
                    old_vendor_id,
                    new_vendor_id,
                    changed_by_user_id,
                    comments
                )
                VALUES ($1, $2, 'UNASSIGNED', $3, NULL, $4, NULL, $5, $6)`,
                [
                    incidentId,
                    mapping.id,
                    mapping.user_id,
                    mapping.vendor_id,
                    req.auth.userId,
                    'Incident unassigned'
                ]
            );

            await client.query('COMMIT');

            return res.status(200).json({
                message: 'Incident unassigned successfully',
                incident_id: incidentId
            });

        } catch (error) {
            await client.query('ROLLBACK');
            next(error);

        } finally {
            client.release();
        }
    }
);


router.patch(
    '/incidents/:id/status',
    validate(changeIncidentStatusSchema),
    async (req, res, next) => {
        const incidentId = Number.parseInt(req.params.id, 10);

        if (!Number.isInteger(incidentId) || incidentId <= 0) {
            return res.status(400).json({
                error: 'Invalid incident ID'
            });
        }

        const client = await pool.connect();

        try {
            await client.query('BEGIN');

            // Find and lock the incident, applying role-based visibility.
            const incidentResult = await client.query(
                `SELECT i.id
                 FROM incident i
                 LEFT JOIN incident_mapping im
                    ON im.incident_id = i.id
                 WHERE i.id = $1
                   AND i.archived_at IS NULL
                   AND (
                       $2 = 'ADMIN'
                       OR ($2 = 'USER' AND (
                           i.created_by = $3 OR im.user_id = $3
                       ))
                       OR ($2 = 'VENDOR' AND im.vendor_id = $4)
                   )
                 FOR UPDATE OF i`,
                [
                    incidentId,
                    req.auth.role,
                    req.auth.userId,
                    req.auth.vendorId
                ]
            );

            if (incidentResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident not found'
                });
            }

            // Find the requested status.
            const statusResult = await client.query(
                `SELECT id, status_code
                 FROM incident_status
                 WHERE status_code = $1`,
                [req.body.status_code]
            );

            if (statusResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(400).json({
                    error: 'Invalid incident status'
                });
            }

            const newStatus = statusResult.rows[0];

            // Lock the mapping and get its current status.
            // Lock the mapping and get its current status.
            const mappingResult = await client.query(
                `SELECT
                    im.id,
                    im.incident_status_id,
                    s.status_code
                FROM incident_mapping im
                JOIN incident_status s
                    ON s.id = im.incident_status_id
                WHERE im.incident_id = $1
                FOR UPDATE OF im`,
                [incidentId]
            );

            if (mappingResult.rowCount === 0) {
                await client.query('ROLLBACK');

                return res.status(404).json({
                    error: 'Incident mapping not found'
                });
            }

            const mapping = mappingResult.rows[0];

            if (mapping.incident_status_id === newStatus.id) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: 'Incident already has this status'
                });
            }
            // Allowed status transitions.
            const allowedTransitions = {
                OPEN: ['ASSIGNED'],
                ASSIGNED: ['IN_PROGRESS', 'OPEN'],
                IN_PROGRESS: ['PENDING', 'RESOLVED'],
                PENDING: ['IN_PROGRESS', 'RESOLVED'],
                RESOLVED: ['CLOSED', 'REOPENED'],
                CLOSED: ['REOPENED'],
                REOPENED: ['ASSIGNED', 'IN_PROGRESS']
            };

            // Vendors can only start work, mark pending or resolve.
            if (
                req.auth.role === 'VENDOR' &&
                !['IN_PROGRESS', 'PENDING', 'RESOLVED'].includes(newStatus.status_code)
            ) {
                await client.query('ROLLBACK');

                return res.status(403).json({
                    error: 'Vendor is not allowed to set this status'
                });
            }

            // Validate the requested transition.
            const currentStatus = mapping.status_code;
            const permittedStatuses = allowedTransitions[currentStatus] || [];

            if (!permittedStatuses.includes(newStatus.status_code)) {
                await client.query('ROLLBACK');

                return res.status(409).json({
                    error: 'Invalid status transition',
                    details: `Cannot change status from ${currentStatus} to ${newStatus.status_code}`
                });
            }

            // Update current status.
            await client.query(
                `UPDATE incident_mapping
                 SET incident_status_id = $1,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [newStatus.id, mapping.id]
            );

            // Record status change in history.
            await client.query(
                `INSERT INTO incident_history (
                    incident_id,
                    mapping_id,
                    action,
                    old_status_id,
                    new_status_id,
                    changed_by_user_id,
                    changed_by_vendor_id,
                    comments
                )
                VALUES ($1, $2, 'STATUS_CHANGED', $3, $4, $5, $6, $7)`,
                [
                    incidentId,
                    mapping.id,
                    mapping.incident_status_id,
                    newStatus.id,
                    req.auth.accountType === 'USER'
                        ? req.auth.userId
                        : null,
                    req.auth.accountType === 'VENDOR'
                        ? req.auth.vendorId
                        : null,
                    `Status changed to ${newStatus.status_code}`
                ]
            );

            await client.query('COMMIT');

            return res.status(200).json({
                message: 'Incident status updated successfully',
                incident_id: incidentId,
                status_code: newStatus.status_code
            });

        } catch (error) {
            await client.query('ROLLBACK');
            next(error);

        } finally {
            client.release();
        }
    }
);


router.get('/incidents/:id/history', async (req, res, next) => {
    const incidentId = Number.parseInt(req.params.id, 10);

    if (!Number.isInteger(incidentId) || incidentId <= 0) {
        return res.status(400).json({ error: 'Invalid incident ID' });
    }

    try {
        const { page, perPage, offset } = getPagination(req.query);
        const action = req.query.action || null;

        const visibility = `
            i.id = $1
            AND i.archived_at IS NULL
            AND (
                $2 = 'ADMIN'
                OR ($2 = 'USER' AND (
                    i.created_by = $3 OR im.user_id = $3
                ))
                OR ($2 = 'VENDOR' AND im.vendor_id = $4)
            )
        `;

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM incident_history ih
             JOIN incident i ON i.id = ih.incident_id
             LEFT JOIN incident_mapping im ON im.incident_id = i.id
             WHERE ${visibility}
               AND ($5::varchar IS NULL OR ih.action = $5)`,
            [
                incidentId,
                req.auth.role,
                req.auth.userId,
                req.auth.vendorId,
                action
            ]
        );

        const result = await pool.query(
            `SELECT
                ih.id,
                ih.incident_id,
                ih.mapping_id,
                ih.action,
                ih.old_status_id,
                old_status.status_code AS old_status,
                ih.new_status_id,
                new_status.status_code AS new_status,
                ih.old_user_id,
                ih.new_user_id,
                ih.old_vendor_id,
                ih.new_vendor_id,
                ih.changed_by_user_id,
                ih.changed_by_vendor_id,
                ih.comments,
                ih.cr_dt
             FROM incident_history ih
             JOIN incident i ON i.id = ih.incident_id
             LEFT JOIN incident_mapping im ON im.incident_id = i.id
             LEFT JOIN incident_status old_status
                ON old_status.id = ih.old_status_id
             LEFT JOIN incident_status new_status
                ON new_status.id = ih.new_status_id
             WHERE ${visibility}
               AND ($5::varchar IS NULL OR ih.action = $5)
             ORDER BY ih.cr_dt DESC, ih.id DESC
             LIMIT $6 OFFSET $7`,
            [
                incidentId,
                req.auth.role,
                req.auth.userId,
                req.auth.vendorId,
                action,
                perPage,
                offset
            ]
        );

        return res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total: countResult.rows[0].total,
                total_pages: Math.ceil(
                    countResult.rows[0].total / perPage
                )
            }
        });

    } catch (error) {
        next(error);
    }
});

router.get('/incident-history/:id', async (req, res, next) => {
    const historyId = Number.parseInt(req.params.id, 10);

    if (!Number.isInteger(historyId) || historyId <= 0) {
        return res.status(400).json({ error: 'Invalid history ID' });
    }

    try {
        const result = await pool.query(
            `SELECT
                ih.*,
                old_status.status_code AS old_status,
                new_status.status_code AS new_status
             FROM incident_history ih
             JOIN incident i ON i.id = ih.incident_id
             LEFT JOIN incident_mapping im ON im.incident_id = i.id
             LEFT JOIN incident_status old_status
                ON old_status.id = ih.old_status_id
             LEFT JOIN incident_status new_status
                ON new_status.id = ih.new_status_id
             WHERE ih.id = $1
               AND i.archived_at IS NULL
               AND (
                   $2 = 'ADMIN'
                   OR ($2 = 'USER' AND (
                       i.created_by = $3 OR im.user_id = $3
                   ))
                   OR ($2 = 'VENDOR' AND im.vendor_id = $4)
               )`,
            [
                historyId,
                req.auth.role,
                req.auth.userId,
                req.auth.vendorId
            ]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Incident history record not found'
            });
        }

        return res.status(200).json({
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
});


router.get('/incident-mappings', async (req, res, next) => {
    try {
        const { page, perPage, offset } = getPagination(req.query);

        const visibility = `
            i.archived_at IS NULL
            AND (
                $1 = 'ADMIN'
                OR ($1 = 'USER' AND (
                    i.created_by = $2 OR im.user_id = $2
                ))
                OR ($1 = 'VENDOR' AND im.vendor_id = $3)
            )
        `;

        const params = [
            req.auth.role,
            req.auth.userId,
            req.auth.vendorId
        ];

        const countResult = await pool.query(
            `SELECT COUNT(*)::int AS total
             FROM incident_mapping im
             JOIN incident i ON i.id = im.incident_id
             WHERE ${visibility}`,
            params
        );

        const result = await pool.query(
            `SELECT
                im.id,
                im.incident_id,
                i.incidentsubject,
                i.priority,
                im.user_id,
                u.username AS assigned_user,
                im.vendor_id,
                v.vendordesc AS assigned_vendor,
                im.incident_status_id,
                s.status_code,
                im.assigned_by,
                assigned_by_user.username AS assigned_by_username,
                im.assigned_at,
                im.updated_at
             FROM incident_mapping im
             JOIN incident i ON i.id = im.incident_id
             LEFT JOIN users u ON u.id = im.user_id
             LEFT JOIN vendors v ON v.id = im.vendor_id
             JOIN incident_status s ON s.id = im.incident_status_id
             LEFT JOIN users assigned_by_user
                ON assigned_by_user.id = im.assigned_by
             WHERE ${visibility}
             ORDER BY im.updated_at DESC, im.id DESC
             LIMIT $4 OFFSET $5`,
            [...params, perPage, offset]
        );

        return res.status(200).json({
            data: result.rows,
            pagination: {
                page,
                per_page: perPage,
                total: countResult.rows[0].total,
                total_pages: Math.ceil(
                    countResult.rows[0].total / perPage
                )
            }
        });

    } catch (error) {
        next(error);
    }
});


router.get('/incident-mappings/:id', async (req, res, next) => {
    const mappingId = Number.parseInt(req.params.id, 10);

    if (!Number.isInteger(mappingId) || mappingId <= 0) {
        return res.status(400).json({
            error: 'Invalid mapping ID'
        });
    }

    try {
        const result = await pool.query(
            `SELECT
                im.id,
                im.incident_id,
                i.incidentsubject,
                i.incidentdesc,
                i.priority,
                im.user_id,
                u.username AS assigned_user,
                im.vendor_id,
                v.vendordesc AS assigned_vendor,
                im.incident_status_id,
                s.status_code,
                im.assigned_by,
                assigned_by_user.username AS assigned_by_username,
                im.assigned_at,
                im.updated_at
             FROM incident_mapping im
             JOIN incident i ON i.id = im.incident_id
             LEFT JOIN users u ON u.id = im.user_id
             LEFT JOIN vendors v ON v.id = im.vendor_id
             JOIN incident_status s ON s.id = im.incident_status_id
             LEFT JOIN users assigned_by_user
                ON assigned_by_user.id = im.assigned_by
             WHERE im.id = $1
               AND i.archived_at IS NULL
               AND (
                   $2 = 'ADMIN'
                   OR ($2 = 'USER' AND (
                       i.created_by = $3 OR im.user_id = $3
                   ))
                   OR ($2 = 'VENDOR' AND im.vendor_id = $4)
               )`,
            [
                mappingId,
                req.auth.role,
                req.auth.userId,
                req.auth.vendorId
            ]
        );

        if (result.rowCount === 0) {
            return res.status(404).json({
                error: 'Incident mapping not found'
            });
        }

        return res.status(200).json({
            data: result.rows[0]
        });

    } catch (error) {
        next(error);
    }
});

export default router;
