import type { Request, Response } from 'express';
import { uploadService } from '../services/upload.service';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

export const uploadController = {
  uploadImage: asyncHandler(async (req: Request, res: Response) => {
    if (!req.file) {
      throw new ApiError(400, 'Image file is required');
    }
    const data = await uploadService.uploadImage({
      buffer: req.file.buffer,
      mimetype: req.file.mimetype,
    });
    return res.status(201).json({
      success: true,
      message: 'Image uploaded',
      data,
    });
  }),
};
