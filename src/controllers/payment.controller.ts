import type { Request, Response } from 'express';
import { paymentService } from '../services/payment.service';
import { asyncHandler } from '../utils/asyncHandler';

export const paymentController = {
  confirmPayment: asyncHandler(async (req: Request, res: Response) => {
    const data = await paymentService.confirmOrderPayment(
      req.params.id as string,
      req.user!.id,
      req.body.transactionId
    );
    return res.status(200).json({
      success: true,
      message: 'Payment initiated or confirmed',
      data,
    });
  }),

  bkashCallback: asyncHandler(async (req: Request, res: Response) => {
    const { paymentID, status } = req.query as {
      paymentID: string;
      status: 'success' | 'failure' | 'cancel';
    };
    const data = await paymentService.handleBkashCallback(paymentID, status);
    return res.status(200).json({
      success: true,
      message: 'bKash payment verified',
      data,
    });
  }),
};
