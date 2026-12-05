import { OrderStatus } from '@prisma/client';
import type { Request, Response } from 'express';
import { orderService } from '../services/order.service';
import { asyncHandler } from '../utils/asyncHandler';

export const orderController = {
  placeOrder: asyncHandler(async (req: Request, res: Response) => {
    const rawKey = req.header('idempotency-key')?.trim();
    const idempotencyKey = rawKey && rawKey.length > 0 && rawKey.length <= 100 ? rawKey : undefined;
    const data = await orderService.placeOrder(req.user!.id, req.body, idempotencyKey);
    return res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      data,
    });
  }),

  listOrders: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as { status?: OrderStatus; page: number; limit: number };
    const result = await orderService.listOrders(req.user!, query);
    return res.status(200).json({
      success: true,
      data: result.items,
      meta: result.meta,
    });
  }),

  getOrderById: asyncHandler(async (req: Request, res: Response) => {
    const data = await orderService.getOrderById(req.params.id as string, req.user!);
    return res.status(200).json({
      success: true,
      message: 'Order fetched',
      data,
    });
  }),

  updateOrderStatus: asyncHandler(async (req: Request, res: Response) => {
    const data = await orderService.updateOrderStatus(
      req.params.id as string,
      req.user!,
      req.body.status
    );
    return res.status(200).json({
      success: true,
      message: 'Order status updated',
      data,
    });
  }),
};
