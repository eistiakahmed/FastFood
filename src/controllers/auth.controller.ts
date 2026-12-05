import type { Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { asyncHandler } from '../utils/asyncHandler';

export const authController = {
  register: asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.register(req.body);
    return res.status(201).json({
      success: true,
      message: 'Registration successful',
      data,
    });
  }),

  login: asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.login(req.body);
    return res.status(200).json({
      success: true,
      message: 'Login successful',
      data,
    });
  }),

  refresh: asyncHandler(async (req: Request, res: Response) => {
    const data = await authService.refresh(req.body.refreshToken);
    return res.status(200).json({
      success: true,
      message: 'Token refreshed',
      data,
    });
  }),

  logout: asyncHandler(async (req: Request, res: Response) => {
    await authService.logout(req.body.refreshToken);
    return res.status(200).json({
      success: true,
      message: 'Logged out successfully',
      data: null,
    });
  }),
};
