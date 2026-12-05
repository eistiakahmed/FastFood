import type { Request, Response } from 'express';
import { reviewService } from '../services/review.service';
import { asyncHandler } from '../utils/asyncHandler';

export const reviewController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await reviewService.createReview(
      req.params.id as string,
      req.user!.id,
      req.body
    );
    return res.status(201).json({
      success: true,
      message: 'Review submitted',
      data,
    });
  }),

  listByRestaurant: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as { page: number; limit: number };
    const result = await reviewService.listRestaurantReviews(req.params.id as string, query);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),
};
