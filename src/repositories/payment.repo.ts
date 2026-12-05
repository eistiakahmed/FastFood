import { PaymentStatus } from '@prisma/client';
import { prisma } from '../config/db';

export const paymentRepository = {
  async findByOrderIdWithOrder(orderId: string) {
    return prisma.payment.findUnique({
      where: { orderId },
      include: {
        order: { select: { id: true, customerId: true, status: true } },
      },
    });
  },

  async findByTransactionId(transactionId: string) {
    return prisma.payment.findFirst({
      where: { transactionId },
      include: {
        order: { select: { id: true, customerId: true, status: true } },
      },
    });
  },

  async updateStatus(orderId: string, status: PaymentStatus, transactionId?: string) {
    return prisma.payment.update({
      where: { orderId },
      data: {
        status,
        ...(transactionId ? { transactionId } : {}),
      },
    });
  },

  /**
   * Atomic claim of a pending payment for processing: sets transactionId as a
   * mutex so concurrent confirms cannot both charge the gateway.
   * Returns the number of rows claimed (0 = someone else owns it / already settled).
   */
  async claimForProcessing(orderId: string, claimId: string): Promise<number> {
    const result = await prisma.payment.updateMany({
      where: { orderId, status: PaymentStatus.pending, transactionId: null },
      data: { transactionId: claimId },
    });
    return result.count;
  },

  async finalizePaid(orderId: string, claimId: string, transactionId: string): Promise<number> {
    const result = await prisma.payment.updateMany({
      where: { orderId, status: PaymentStatus.pending, transactionId: claimId },
      data: { status: PaymentStatus.paid, transactionId },
    });
    return result.count;
  },
};
