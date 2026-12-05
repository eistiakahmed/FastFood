import request from 'supertest';
import { OrderStatus, PaymentMethod, PaymentStatus, Prisma, UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';
process.env.BKASH_BASE_URL = 'https://tokenized.sandbox.bka.sh/v1.2.0-beta';
process.env.BKASH_APP_KEY = 'sandbox_key';
process.env.BKASH_APP_SECRET = 'sandbox_secret';
process.env.BKASH_USERNAME = 'sandbox_user';
process.env.BKASH_PASSWORD = 'sandbox_password';
process.env.BKASH_CALLBACK_URL = 'http://localhost:5000/api/v1/payments/bkash/callback';

const mockCache = new Map<string, string>();

jest.mock('../../src/config/redis', () => ({
  ensureRedisConnected: jest.fn(async () => true),
  redis: {
    status: 'ready',
    connect: jest.fn(),
    get: jest.fn(async (key: string) => mockCache.get(key) ?? null),
    set: jest.fn(async (key: string, val: string) => {
      mockCache.set(key, val);
      return 'OK';
    }),
  },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/repositories/payment.repo', () => ({
  paymentRepository: {
    findByOrderIdWithOrder: jest.fn(),
    findByTransactionId: jest.fn(),
    updateStatus: jest.fn(),
  },
}));

import app from '../../src/app';
import { bkashClient } from '../../src/services/bkash.client';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';
import { paymentRepository } from '../../src/repositories/payment.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockPayRepo = paymentRepository as jest.Mocked<typeof paymentRepository>;

const ORDER_ID = '11111111-1111-4111-8111-111111111111';

describe('bKash Tokenized Checkout Integration', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    mockCache.clear();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  test('bkashClient.getIdToken grants and caches id_token in Redis', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        statusCode: '0000',
        statusMessage: 'Successful',
        id_token: 'tok_123',
        refresh_token: 'ref_123',
        expires_in: 3600,
      }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const t1 = await bkashClient.getIdToken();
    const t2 = await bkashClient.getIdToken();

    expect(t1).toBe('tok_123');
    expect(t2).toBe('tok_123');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain('/tokenized/checkout/token/grant');
  });

  test('POST /api/v1/orders/:id/payment initiates bKash checkout and returns bkashURL', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });
    mockPayRepo.findByOrderIdWithOrder.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.pending,
      amount: new Prisma.Decimal(610),
      transactionId: null,
      order: { id: ORDER_ID, customerId: 'cust-1', status: OrderStatus.PLACED },
    });
    mockPayRepo.updateStatus.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.pending,
      amount: new Prisma.Decimal(610),
      transactionId: 'TR001122',
    });

    mockCache.set('bkash:id_token', JSON.stringify('cached_tok'));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        statusCode: '0000',
        paymentID: 'TR001122',
        bkashURL: 'https://sandbox.payment.bkash.com/checkout?paymentID=TR001122',
      }),
    }) as unknown as typeof fetch;

    const res = await request(app)
      .post(`/api/v1/orders/${ORDER_ID}/payment`)
      .set('Authorization', `Bearer ${token}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body.data.paymentID).toBe('TR001122');
    expect(res.body.data.bkashURL).toContain('TR001122');
  });

  test('GET /api/v1/payments/bkash/callback executes and verifies amount before marking paid', async () => {
    mockPayRepo.findByTransactionId.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.pending,
      amount: new Prisma.Decimal(610),
      transactionId: 'TR001122',
      order: { id: ORDER_ID, customerId: 'cust-1', status: OrderStatus.PLACED },
    });
    mockPayRepo.updateStatus.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.paid,
      amount: new Prisma.Decimal(610),
      transactionId: 'TRX999888',
    });

    mockCache.set('bkash:id_token', JSON.stringify('cached_tok'));
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        statusCode: '0000',
        paymentID: 'TR001122',
        trxID: 'TRX999888',
        amount: '610.00',
      }),
    }) as unknown as typeof fetch;

    const res = await request(app).get(
      '/api/v1/payments/bkash/callback?paymentID=TR001122&status=success'
    );

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe(PaymentStatus.paid);
    expect(mockPayRepo.updateStatus).toHaveBeenCalledWith(
      ORDER_ID,
      PaymentStatus.paid,
      'TRX999888'
    );
  });

  test('GET /api/v1/payments/bkash/callback rejects cancelled payment with 402', async () => {
    mockPayRepo.findByTransactionId.mockResolvedValue({
      id: 'pay-1',
      orderId: ORDER_ID,
      method: PaymentMethod.bkash,
      status: PaymentStatus.pending,
      amount: new Prisma.Decimal(610),
      transactionId: 'TR001122',
      order: { id: ORDER_ID, customerId: 'cust-1', status: OrderStatus.PLACED },
    });

    const res = await request(app).get(
      '/api/v1/payments/bkash/callback?paymentID=TR001122&status=cancel'
    );

    expect(res.status).toBe(402);
    expect(mockPayRepo.updateStatus).toHaveBeenCalledWith(ORDER_ID, PaymentStatus.failed);
  });
});
