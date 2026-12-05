import type { Request, Response } from 'express';
import { deliveryService } from '../services/delivery.service';
import { asyncHandler } from '../utils/asyncHandler';

export const deliveryController = {
  listAvailable: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as { page: number; limit: number };
    const result = await deliveryService.listAvailable(query);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),

  acceptOrder: asyncHandler(async (req: Request, res: Response) => {
    const data = await deliveryService.acceptOrder(req.params.orderId as string, req.user!.id);
    return res.status(201).json({
      success: true,
      message: 'Delivery assigned',
      data,
    });
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const data = await deliveryService.updateStatus(
      req.params.id as string,
      req.user!.id,
      req.body.status
    );
    return res.status(200).json({
      success: true,
      message: 'Delivery status updated',
      data,
    });
  }),
};
