import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { REGISTERABLE_ROLES } from '../constants/roles';

const bdPhoneSchema = z
  .string()
  .trim()
  .regex(/^01\d{9}$/, 'Phone must be a valid Bangladeshi number (01XXXXXXXXX)');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Za-z]/, 'Password must contain at least one letter')
  .regex(/\d/, 'Password must contain at least one number');

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be 2–60 characters').max(60),
    email: z.string().trim().email('Invalid email address').toLowerCase(),
    phone: bdPhoneSchema,
    password: passwordSchema,
    role: z.enum(REGISTERABLE_ROLES).default(UserRole.customer),
  }),
};

export const loginSchema = {
  body: z
    .object({
      email: z.string().trim().email().toLowerCase().optional(),
      phone: bdPhoneSchema.optional(),
      password: z.string().min(1, 'Password is required'),
    })
    .refine((data) => Boolean(data.email || data.phone), {
      message: 'Either email or phone is required',
      path: ['email'],
    }),
};

export const refreshSchema = {
  body: z.object({
    refreshToken: z.string().min(1, 'Refresh token is required'),
  }),
};

export const updateProfileSchema = {
  body: z
    .object({
      name: z.string().trim().min(2).max(60).optional(),
      phone: bdPhoneSchema.optional(),
    })
    .refine((data) => Boolean(data.name || data.phone), {
      message: 'At least one field (name or phone) is required',
    }),
};
