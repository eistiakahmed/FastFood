import type { Request, Response } from 'express';
import { cartService } from '../services/cart.service';
import { asyncHandler } from '../utils/asyncHandler';

export const cartController = {
  getCart: asyncHandler(async (req: Request, res: Response) => {
    const data = await cartService.getCart(req.user!.id);
    return res.status(200).json({
      success: true,
      message: 'Cart fetched',
      data,
    });
  }),

  addItem: asyncHandler(async (req: Request, res: Response) => {
    const data = await cartService.addItem(req.user!.id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Item added to cart',
      data,
    });
  }),

  updateItem: asyncHandler(async (req: Request, res: Response) => {
    const data = await cartService.updateItemQuantity(
      req.user!.id,
      req.params.id as string,
      req.body.quantity
    );
    return res.status(200).json({
      success: true,
      message: 'Cart item updated',
      data,
    });
  }),

  removeItem: asyncHandler(async (req: Request, res: Response) => {
    const data = await cartService.removeItem(req.user!.id, req.params.id as string);
    return res.status(200).json({
      success: true,
      message: 'Cart item removed',
      data,
    });
  }),
};
