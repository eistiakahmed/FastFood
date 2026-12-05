import type { NextFunction, Request, Response } from 'express';
import { MulterError } from 'multer';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import { ApiError, type FieldError } from '../utils/ApiError';
import { env } from '../config/env';
import { logger } from '../config/logger';
import { captureException } from '../config/sentry';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    const errors: FieldError[] = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    res.status(400).json({
      success: false,
      message: 'Validation error',
      errors,
    });
    return;
  }

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...(err.errors.length > 0 ? { errors: err.errors } : {}),
    });
    return;
  }

  if (err instanceof MulterError) {
    const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds 5MB limit' : err.message;
    res.status(statusCode).json({ success: false, message });
    return;
  }

  // Map Prisma engine errors to proper HTTP statuses so concurrency edge
  // cases (unique violation races, update-after-delete) don't surface as 500s.
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    logger.warn('Prisma known error', {
      code: err.code,
      method: req.method,
      url: req.originalUrl,
      meta: err.meta as object,
    });

    if (err.code === 'P2002') {
      res.status(409).json({ success: false, message: 'Resource already exists' });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ success: false, message: 'Resource not found' });
      return;
    }
    if (err.code === 'P2003') {
      res.status(409).json({ success: false, message: 'Operation violates a data constraint' });
      return;
    }
  }

  logger.error('Unhandled error', {
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
    message: err.message,
    stack: err.stack,
  });
  captureException(err, {
    requestId: req.requestId,
    method: req.method,
    url: req.originalUrl,
  });

  res.status(500).json({
    success: false,
    message: 'Internal server error',
    ...(env.NODE_ENV === 'development' ? { stack: err.stack } : {}),
  });
}
