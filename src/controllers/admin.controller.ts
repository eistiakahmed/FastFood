import { OrderStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { adminService } from '../services/admin.service';
import { asyncHandler } from '../utils/asyncHandler';

export const adminController = {
  listOrders: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      status?: OrderStatus;
      restaurantId?: string;
      customerId?: string;
      page: number;
      limit: number;
    };
    const result = await adminService.listOrders(query);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),

  updateUserStatus: asyncHandler(async (req: Request, res: Response) => {
    const data = await adminService.updateUserStatus(
      req.params.id as string,
      req.user!.id,
      req.body.status
    );
    return res.status(200).json({
      success: true,
      message: 'User status updated',
      data,
    });
  }),

  approveRestaurant: asyncHandler(async (req: Request, res: Response) => {
    const data = await adminService.approveRestaurant(
      req.params.id as string,
      req.body.isApproved
    );
    return res.status(200).json({
      success: true,
      message: 'Restaurant approval updated',
      data,
    });
  }),
};
