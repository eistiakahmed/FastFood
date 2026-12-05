import { z } from 'zod';

const uuidParam = z.object({
  id: z.string().uuid('Invalid UUID parameter'),
});

const timeStringSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Time must be HH:MM or HH:MM:SS');

export const createCategorySchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Category name must be at least 2 characters').max(60),
  }),
};

export const listRestaurantsSchema = {
  query: z
    .object({
      category: z.string().uuid().optional(),
      rating: z.coerce.number().min(0).max(5).optional(),
      isOpen: z
        .enum(['true', 'false'])
        .transform((v) => v === 'true')
        .optional(),
      lat: z.coerce.number().min(-90).max(90).optional(),
      lng: z.coerce.number().min(-180).max(180).optional(),
      radius: z.coerce.number().positive().max(100).default(10),
      keyword: z.string().trim().max(100).optional(),
      sort: z.enum(['rating', 'distance', 'name']).default('rating'),
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    })
    .refine((q) => (q.lat === undefined) === (q.lng === undefined), {
      message: 'Both lat and lng must be provided together',
      path: ['lat'],
    }),
};

export const idParamSchema = {
  params: uuidParam,
};

export const createRestaurantSchema = {
  body: z.object({
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional(),
    address: z.string().trim().min(5).max(300),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    openingTime: timeStringSchema.optional(),
    closingTime: timeStringSchema.optional(),
  }),
};

export const updateRestaurantSchema = {
  params: uuidParam,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(500).optional(),
      address: z.string().trim().min(5).max(300).optional(),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
      openingTime: timeStringSchema.optional(),
      closingTime: timeStringSchema.optional(),
      isOpen: z.boolean().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const createMenuItemSchema = {
  params: uuidParam,
  body: z.object({
    categoryId: z.string().uuid('Invalid categoryId'),
    name: z.string().trim().min(2).max(100),
    description: z.string().trim().max(500).optional(),
    price: z.number().positive('Price must be greater than 0'),
    isAvailable: z.boolean().default(true),
    imageUrl: z.string().url('Invalid image URL').optional(),
  }),
};

export const updateMenuItemSchema = {
  params: uuidParam,
  body: z
    .object({
      categoryId: z.string().uuid('Invalid categoryId').optional(),
      name: z.string().trim().min(2).max(100).optional(),
      description: z.string().trim().max(500).optional(),
      price: z.number().positive('Price must be greater than 0').optional(),
      isAvailable: z.boolean().optional(),
      imageUrl: z.string().url('Invalid image URL').nullable().optional(),
    })
    .refine((b) => Object.keys(b).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};
