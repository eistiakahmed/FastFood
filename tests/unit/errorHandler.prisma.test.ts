import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

import { errorHandler } from '../../src/middlewares/errorHandler';

function mockRes() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  };
  return res as unknown as Response;
}

function call(err: Error): Response {
  const req = { method: 'GET', originalUrl: '/test' } as Request;
  const res = mockRes();
  const next = jest.fn() as unknown as NextFunction;
  errorHandler(err, req, res, next);
  return res;
}

describe('Error handler: Prisma known error mapping', () => {
  test('maps P2002 unique constraint violation to 409', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
      code: 'P2002',
      clientVersion: '6.19.3',
    });

    const res = call(err);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, message: 'Resource already exists' })
    );
  });

  test('maps P2025 record not found to 404', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Record not found', {
      code: 'P2025',
      clientVersion: '6.19.3',
    });

    const res = call(err);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, message: 'Resource not found' })
    );
  });

  test('maps P2003 foreign key violation to 409', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Foreign key constraint failed', {
      code: 'P2003',
      clientVersion: '6.19.3',
    });

    const res = call(err);
    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, message: 'Operation violates a data constraint' })
    );
  });

  test('falls back to 500 for unmapped Prisma error codes', () => {
    const err = new Prisma.PrismaClientKnownRequestError('Query timed out', {
      code: 'P2024',
      clientVersion: '6.19.3',
    });

    const res = call(err);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});
