import type { Request, Response } from 'express';
import { categoryService } from '../services/category.service';
import { asyncHandler } from '../utils/asyncHandler';

export const categoryController = {
  list: asyncHandler(async (_req: Request, res: Response) => {
    const data = await categoryService.listCategories();
    return res.status(200).json({
      success: true,
      message: 'Categories fetched',
      data,
    });
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const data = await categoryService.createCategory(req.body.name);
    return res.status(201).json({
      success: true,
      message: 'Category created',
      data,
    });
  }),
};
