import crypto from 'crypto';
import { PaymentMethod } from '@prisma/client';

export interface PaymentChargeResult {
  paid: boolean;
  transactionId: string;
}

export interface PaymentGatewayAdapter {
  confirmCharge(params: {
    orderId: string;
    amount: number;
    method: PaymentMethod;
    transactionId?: string;
  }): Promise<PaymentChargeResult>;
}

// shortcut: mock online payment adapter for assessment scope; swap with bKash/Stripe SDK in production
export const mockPaymentAdapter: PaymentGatewayAdapter = {
  async confirmCharge({ method, transactionId }) {
    const prefix = method === PaymentMethod.bkash ? 'BKH' : 'CRD';
    return {
      paid: true,
      transactionId: transactionId ?? `${prefix}_${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
    };
  },
};
