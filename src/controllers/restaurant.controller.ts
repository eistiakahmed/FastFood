import type { Request, Response } from 'express';
import { restaurantService, type ListRestaurantsQuery } from '../services/restaurant.service';
import { asyncHandler } from '../utils/asyncHandler';

export const restaurantController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const result = await restaurantService.listRestaurants(
      req.query as unknown as ListRestaurantsQuery
    );
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    const data = await restaurantService.getRestaurantById(req.params.id as string, req.user!);
    return res.status(200).json({
      success: true,
      message: 'Restaurant fetched',
      data,
    });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await restaurantService.createRestaurant(req.user!.id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Restaurant created and pending admin approval',
      data,
    });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const data = await restaurantService.updateRestaurant(req.params.id as string, req.user!, req.body);
    return res.status(200).json({
      success: true,
      message: 'Restaurant updated',
      data,
    });
  }),
};
