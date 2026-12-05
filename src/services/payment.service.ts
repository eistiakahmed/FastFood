import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import { ensureRedisConnected, redis } from '../config/redis';
import { paymentRepository } from '../repositories/payment.repo';
import { ApiError } from '../utils/ApiError';
import { bkashClient, isBkashConfigured } from './bkash.client';
import { mockPaymentAdapter, type PaymentGatewayAdapter } from './payment.adapter';

const PAYMENT_LOCK_TTL_SECONDS = 30;

export const paymentService = {
  async confirmOrderPayment(
    orderId: string,
    customerId: string,
    transactionId?: string,
    adapter: PaymentGatewayAdapter = mockPaymentAdapter
  ) {
    const payment = await paymentRepository.findByOrderIdWithOrder(orderId);
    if (!payment) {
      throw new ApiError(404, 'Order payment not found');
    }
    if (payment.order.customerId !== customerId) {
      throw new ApiError(403, 'Access denied');
    }
    if (
      payment.order.status === OrderStatus.CANCELLED ||
      payment.order.status === OrderStatus.REJECTED
    ) {
      throw new ApiError(409, 'Cannot pay for a cancelled or rejected order');
    }
    if (payment.method === PaymentMethod.cod) {
      throw new ApiError(400, 'Cash on delivery is collected by the rider upon delivery');
    }

    // Idempotent: ignore duplicate payment confirmation if already paid
    if (payment.status === PaymentStatus.paid) {
      return payment;
    }

    const lockKey = `pay:lock:${orderId}`;
    let lockAcquired = false;
    if (typeof redis.set === 'function' && (await ensureRedisConnected())) {
      const locked = await redis.set(lockKey, '1', 'EX', PAYMENT_LOCK_TTL_SECONDS, 'NX');
      if (!locked) {
        throw new ApiError(409, 'Payment confirmation already in progress');
      }
      lockAcquired = true;
    }

    try {
      // Re-check after acquiring lock in case another replica just completed it
      const fresh = await paymentRepository.findByOrderIdWithOrder(orderId);
      if (fresh?.status === PaymentStatus.paid) {
        return fresh;
      }

      if (payment.method === PaymentMethod.bkash && isBkashConfigured()) {
        const created = await bkashClient.createPayment({
          orderId,
          amount: Number(payment.amount),
          payerReference: customerId,
        });
        const updated = await paymentRepository.updateStatus(
          orderId,
          PaymentStatus.pending,
          created.paymentID
        );
        return {
          ...updated,
          paymentID: created.paymentID,
          bkashURL: created.bkashURL,
        };
      }

      const result = await adapter.confirmCharge({
        orderId,
        amount: Number(payment.amount),
        method: payment.method,
        transactionId,
      });

      if (!result.paid) {
        await paymentRepository.updateStatus(orderId, PaymentStatus.failed, result.transactionId);
        throw new ApiError(402, 'Payment failed');
      }

      return paymentRepository.updateStatus(orderId, PaymentStatus.paid, result.transactionId);
    } finally {
      if (lockAcquired && typeof redis.del === 'function') {
        await redis.del(lockKey).catch(() => undefined);
      }
    }
  },

  async handleBkashCallback(paymentID: string, status: 'success' | 'failure' | 'cancel') {
    const payment = await paymentRepository.findByTransactionId(paymentID);
    if (!payment) {
      throw new ApiError(404, 'Payment session not found');
    }

    if (payment.status === PaymentStatus.paid) {
      return payment;
    }

    if (status !== 'success') {
      await paymentRepository.updateStatus(payment.orderId, PaymentStatus.failed);
      throw new ApiError(402, `bKash payment ${status}`);
    }

    const executed = await bkashClient.executeOrQueryPayment(paymentID);
    const amountMatches =
      executed.amount !== undefined &&
      Math.abs(Number(executed.amount) - Number(payment.amount)) < 0.01;

    if (executed.statusCode !== '0000' || !executed.trxID || !amountMatches) {
      await paymentRepository.updateStatus(payment.orderId, PaymentStatus.failed);
      throw new ApiError(402, executed.statusMessage ?? 'bKash payment verification failed');
    }

    return paymentRepository.updateStatus(payment.orderId, PaymentStatus.paid, executed.trxID);
  },
};
