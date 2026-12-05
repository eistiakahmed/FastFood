import type { Request, Response } from 'express';
import { menuItemService } from '../services/menuItem.service';
import { asyncHandler } from '../utils/asyncHandler';

export const menuItemController = {
  getMenu: asyncHandler(async (req: Request, res: Response) => {
    const data = await menuItemService.getMenuByRestaurant(req.params.id as string, req.user!);
    return res.status(200).json({
      success: true,
      message: 'Menu fetched',
      data,
    });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await menuItemService.addMenuItem(req.params.id as string, req.user!.id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Menu item created',
      data,
    });
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const data = await menuItemService.updateMenuItem(req.params.id as string, req.user!.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Menu item updated',
      data,
    });
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    await menuItemService.deleteMenuItem(req.params.id as string, req.user!.id);
    return res.status(200).json({
      success: true,
      message: 'Menu item deleted',
      data: null,
    });
  }),
};
