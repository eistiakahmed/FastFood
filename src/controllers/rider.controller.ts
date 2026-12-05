import type { Request, Response } from 'express';
import { riderService } from '../services/rider.service';
import { asyncHandler } from '../utils/asyncHandler';

export const riderController = {
  updateAvailability: asyncHandler(async (req: Request, res: Response) => {
    const data = await riderService.updateAvailability(req.user!.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Rider profile updated',
      data,
    });
  }),
};
