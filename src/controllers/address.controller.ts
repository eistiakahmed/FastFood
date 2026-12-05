import type { Request, Response } from 'express';
import { addressService } from '../services/address.service';
import { asyncHandler } from '../utils/asyncHandler';

export const addressController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await addressService.createAddress(req.user!.id, req.body);
    return res.status(201).json({
      success: true,
      message: 'Address added',
      data,
    });
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const data = await addressService.listAddresses(req.user!.id);
    return res.status(200).json({
      success: true,
      message: 'Addresses fetched',
      data,
    });
  }),
};
