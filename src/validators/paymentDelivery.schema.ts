import { DeliveryStatus } from '@prisma/client';
import { z } from 'zod';

export const confirmPaymentSchema = {
  params: z.object({
    id: z.string().uuid('Invalid order ID'),
  }),
  body: z.object({
    transactionId: z.string().trim().min(4).max(100).optional(),
  }),
};

export const bkashCallbackSchema = {
  query: z.object({
    paymentID: z.string().trim().min(4, 'paymentID is required'),
    status: z.enum(['success', 'failure', 'cancel']),
  }),
};

export const availableDeliveriesSchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const acceptDeliverySchema = {
  params: z.object({
    orderId: z.string().uuid('Invalid order ID'),
  }),
};

export const updateDeliveryStatusSchema = {
  params: z.object({
    id: z.string().uuid('Invalid delivery ID'),
  }),
  body: z.object({
    status: z.enum([DeliveryStatus.picked_up, DeliveryStatus.delivered], {
      errorMap: () => ({ message: 'Invalid status' }),
    }),
  }),
};

export const updateRiderAvailabilitySchema = {
  body: z
    .object({
      isAvailable: z.boolean().optional(),
      vehicleType: z.string().trim().min(2).max(30).optional(),
      currentLat: z.number().min(-90).max(90).optional(),
      currentLng: z.number().min(-180).max(180).optional(),
    })
    .refine((b) => (b.currentLat === undefined) === (b.currentLng === undefined), {
      message: 'Both currentLat and currentLng must be provided together',
      path: ['currentLat'],
    })
    .refine((b) => Object.keys(b).length > 0, {
      message: 'At least one field must be provided',
    }),
};
