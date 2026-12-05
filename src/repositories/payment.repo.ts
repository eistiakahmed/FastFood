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

  async updateStatus(orderId: string, status: PaymentStatus, transactionId?: string) {
    return prisma.payment.update({
      where: { orderId },
      data: {
        status,
        ...(transactionId ? { transactionId } : {}),
      },
    });
  },
};
