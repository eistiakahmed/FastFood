import type { Request, Response } from 'express';
import { userService } from '../services/user.service';
import { asyncHandler } from '../utils/asyncHandler';

export const userController = {
  getMe: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.getMe(req.user!.id);
    return res.status(200).json({
      success: true,
      message: 'Profile fetched',
      data: user,
    });
  }),

  updateMe: asyncHandler(async (req: Request, res: Response) => {
    const user = await userService.updateMe(req.user!.id, req.body);
    return res.status(200).json({
      success: true,
      message: 'Profile updated',
      data: user,
    });
  }),
};
