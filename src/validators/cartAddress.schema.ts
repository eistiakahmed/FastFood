import { z } from 'zod';

export const idParamSchema = {
  params: z.object({
    id: z.string().uuid('Invalid UUID parameter'),
  }),
};

export const createAddressSchema = {
  body: z
    .object({
      label: z.string().trim().min(1).max(40).optional(),
      addressLine: z.string().trim().min(5, 'Address line is too short').max(300),
      lat: z.number().min(-90).max(90).optional(),
      lng: z.number().min(-180).max(180).optional(),
      isDefault: z.boolean().default(false),
    })
    .refine((b) => (b.lat === undefined) === (b.lng === undefined), {
      message: 'Both lat and lng must be provided together',
      path: ['lat'],
    }),
};

export const addCartItemSchema = {
  body: z.object({
    menuItemId: z.string().uuid('Invalid menuItemId'),
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(50).default(1),
    clearCart: z.boolean().default(false),
  }),
};

export const updateCartItemSchema = {
  params: idParamSchema.params,
  body: z.object({
    quantity: z.number().int().min(1, 'Quantity must be at least 1').max(50),
  }),
};
