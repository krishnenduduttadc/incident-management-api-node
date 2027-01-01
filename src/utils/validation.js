
import { z } from 'zod';

// Incident type validation
export const incidentTypeSchema = z.object({
    type_code: z.string()
        .trim()
        .min(1, 'Type code is required')
        .max(50),

    incidentdesc: z.string()
        .trim()
        .max(255)
        .optional()
        .nullable()
});

// Incident status validation
export const incidentStatusSchema = z.object({
    status_code: z.string()
        .trim()
        .min(1, 'Status code is required')
        .max(50),

    status_desc: z.string()
        .trim()
        .max(255)
        .optional()
        .nullable()
});


export const updateIncidentTypeSchema = incidentTypeSchema
    .partial()
    .refine(
        data => Object.keys(data).length > 0,
        'At least one field is required'
    );

export const updateIncidentStatusSchema = incidentStatusSchema
    .partial()
    .refine(
        data => Object.keys(data).length > 0,
        'At least one field is required'
    );


export const userSchema = z.object({
    userid: z.string()
        .trim()
        .min(1, 'User ID is required')
        .max(100),

    username: z.string()
        .trim()
        .min(1, 'Username is required')
        .max(150),

    email: z.string()
        .trim()
        .email('Invalid email address')
        .max(255)
        .optional()
        .nullable(),

    active: z.boolean().optional().default(true)
});

export const vendorSchema = z.object({
    vendorid: z.string()
        .trim()
        .min(1, 'Vendor ID is required')
        .max(100),

    vendordesc: z.string()
        .trim()
        .min(1, 'Vendor description is required')
        .max(500)
});


export const updateUserSchema = userSchema
    .partial()
    .refine(
        data => Object.keys(data).length > 0,
        'At least one field is required'
    );

export const updateVendorSchema = vendorSchema
    .partial()
    .refine(
        data => Object.keys(data).length > 0,
        'At least one field is required'
    );


export const loginSchema = z.object({
    account_type: z.enum(['USER', 'VENDOR']),

    login_id: z.string()
        .trim()
        .min(1, 'Login ID is required')
        .max(100),

    password: z.string()
        .min(1, 'Password is required')
        .max(128)
});

export const refreshTokenSchema = z.object({
    refresh_token: z.string()
        .min(1, 'Refresh token is required')
});


export const createIncidentSchema = z.object({
    incidentsubject: z.string()
        .trim()
        .min(1, 'Incident subject is required')
        .max(255),

    incidentdesc: z.string()
        .optional()
        .nullable(),

    incident_type_id: z.number()
        .int()
        .positive()
        .optional()
        .nullable(),

    priority: z.enum([
        'LOW',
        'MEDIUM',
        'HIGH',
        'CRITICAL'
    ]).default('MEDIUM'),

    initial_status_id: z.number()
        .int()
        .positive()
});



export const updateIncidentSchema = z.object({
    incidentsubject: z.string()
        .trim()
        .min(1, 'Incident subject is required')
        .max(255)
        .optional(),

    incidentdesc: z.string()
        .nullable()
        .optional(),

    incident_type_id: z.number()
        .int()
        .positive()
        .nullable()
        .optional(),

    priority: z.enum([
        'LOW',
        'MEDIUM',
        'HIGH',
        'CRITICAL'
    ]).optional()
}).refine(
    data => Object.keys(data).length > 0,
    'At least one field is required'
);



export const assignIncidentSchema = z.object({
    user_id: z.number()
        .int()
        .positive()
        .optional(),

    vendor_id: z.number()
        .int()
        .positive()
        .optional()
}).refine(
    data => {
        return (
            (data.user_id !== undefined && data.vendor_id === undefined) ||
            (data.vendor_id !== undefined && data.user_id === undefined)
        );
    },
    {
        message: 'Provide exactly one of user_id or vendor_id'
    }
);


export const changeIncidentStatusSchema = z.object({
    status_code: z.string()
        .trim()
        .min(1, 'Status code is required')
        .max(50)
});

export const createCredentialSchema = z.object({
    account_type: z.enum(['USER', 'VENDOR']),

    user_id: z.number().int().positive().optional(),

    vendor_id: z.number().int().positive().optional(),

    login_id: z.string()
        .trim()
        .min(1)
        .max(100),

    password: z.string()
        .min(12)
        .max(128)
}).refine(
    data => {
        if (data.account_type === 'USER') {
            return data.user_id !== undefined &&
                   data.vendor_id === undefined;
        }

        return data.vendor_id !== undefined &&
               data.user_id === undefined;
    },
    {
        message: 'Provide the correct user_id or vendor_id for account_type'
    }
);

export const updateCredentialStatusSchema = z.object({
    active: z.boolean()
});
