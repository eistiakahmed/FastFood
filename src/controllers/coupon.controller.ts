import type { Request, Response } from 'express';
import { couponService } from '../services/coupon.service';
import { asyncHandler } from '../utils/asyncHandler';

export const couponController = {
  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await couponService.createCoupon(req.body);
    return res.status(201).json({
      success: true,
      message: 'Coupon created',
      data,
    });
  }),

  validate: asyncHandler(async (req: Request, res: Response) => {
    const data = await couponService.validateCouponForCart(req.user!.id, req.body.code);
    return res.status(200).json({
      success: true,
      message: 'Coupon is valid',
      data,
    });
  }),
};
