import { randomUUID } from 'crypto';
import { OrderStatus, PaymentMethod, PaymentStatus } from '@prisma/client';
import { paymentRepository } from '../repositories/payment.repo';
import { ApiError } from '../utils/ApiError';
import { mockPaymentAdapter, type PaymentGatewayAdapter } from './payment.adapter';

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

    // Claim the payment BEFORE charging: the claim (stored as transactionId)
    // is an atomic mutex, so concurrent confirms cannot double-charge. For a
    // real gateway, pass the same id as the gateway idempotency key.
    const claimId = transactionId ?? `claim_${randomUUID()}`;
    const claimed = await paymentRepository.claimForProcessing(orderId, claimId);
    if (claimed === 0) {
      const current = await paymentRepository.findByOrderIdWithOrder(orderId);
      if (current && current.status === PaymentStatus.paid) {
        // Completed by a concurrent request while we raced — idempotent success
        return current;
      }
      throw new ApiError(409, 'Payment is already being processed');
    }

    const result = await adapter.confirmCharge({
      orderId,
      amount: Number(payment.amount),
      method: payment.method,
      transactionId: claimId,
    });

    if (!result.paid) {
      await paymentRepository.updateStatus(orderId, PaymentStatus.failed, result.transactionId);
      throw new ApiError(402, 'Payment failed');
    }

    await paymentRepository.finalizePaid(orderId, claimId, result.transactionId);
    const finalPayment = await paymentRepository.findByOrderIdWithOrder(orderId);
    if (!finalPayment) {
      throw new ApiError(404, 'Order payment not found');
    }
    return finalPayment;
  },
};
