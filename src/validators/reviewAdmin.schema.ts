import { OrderStatus, UserStatus } from '@prisma/client';
import { z } from 'zod';

const idParam = z.object({
  id: z.string().uuid('Invalid UUID parameter'),
});

export const createReviewSchema = {
  params: idParam,
  body: z.object({
    rating: z.number().int('Rating must be an integer').min(1).max(5),
    comment: z.string().trim().max(1000).optional(),
  }),
};

export const listReviewsSchema = {
  params: idParam,
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const adminListOrdersSchema = {
  query: z.object({
    status: z.nativeEnum(OrderStatus).optional(),
    restaurantId: z.string().uuid().optional(),
    customerId: z.string().uuid().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
};

export const updateUserStatusSchema = {
  params: idParam,
  body: z.object({
    status: z.nativeEnum(UserStatus),
  }),
};

export const approveRestaurantSchema = {
  params: idParam,
  body: z.object({
    isApproved: z.boolean().default(true),
  }),
};
