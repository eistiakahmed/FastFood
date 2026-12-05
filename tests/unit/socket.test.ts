import http from 'http';
import { AddressInfo } from 'net';
import { io as ioc, type Socket as ClientSocket } from 'socket.io-client';
import { OrderStatus, UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/repositories/rider.repo', () => ({
  riderRepository: {
    findByUserId: jest.fn(async () => ({ isAvailable: true })),
  },
}));

import { closeSocketServer, initSocketServer } from '../../src/sockets';
import { emitDeliveryAvailable, emitOrderNew, emitOrderStatus } from '../../src/sockets/order.socket';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;

describe('Phase 9: Real-Time Socket.IO', () => {
  let httpServer: http.Server;
  let port: number;
  const clients: ClientSocket[] = [];

  beforeAll(async () => {
    httpServer = http.createServer();
    initSocketServer(httpServer);
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => {
        port = (httpServer.address() as AddressInfo).port;
        resolve();
      });
    });
  });

  afterEach(() => {
    while (clients.length > 0) {
      clients.pop()?.disconnect();
    }
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await closeSocketServer();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
  });

  test('Rejects unauthenticated or blocked socket connections', async () => {
    const noTokenClient = ioc(`http://localhost:${port}`, { autoConnect: false });
    clients.push(noTokenClient);

    const noTokenErr = await new Promise<Error>((resolve) => {
      noTokenClient.on('connect_error', resolve);
      noTokenClient.connect();
    });
    expect(noTokenErr.message).toBe('Unauthorized');

    const blockedToken = signAccessToken('blocked-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'blocked-1',
      role: UserRole.customer,
      status: UserStatus.blocked,
    });

    const blockedClient = ioc(`http://localhost:${port}`, {
      auth: { token: blockedToken },
      autoConnect: false,
    });
    clients.push(blockedClient);

    const blockedErr = await new Promise<Error>((resolve) => {
      blockedClient.on('connect_error', resolve);
      blockedClient.connect();
    });
    expect(blockedErr.message).toBe('Unauthorized');
  });

  test('Routes order:new, order:status, and delivery:available to targeted rooms', async () => {
    mockUserRepo.findAuthStateById.mockImplementation(async (id: string) => {
      if (id === 'owner-1') return { id, role: UserRole.owner, status: UserStatus.active };
      if (id === 'cust-1') return { id, role: UserRole.customer, status: UserStatus.active };
      return { id, role: UserRole.rider, status: UserStatus.active };
    });

    const ownerClient = ioc(`http://localhost:${port}`, {
      auth: { token: signAccessToken('owner-1', UserRole.owner) },
    });
    const custClient = ioc(`http://localhost:${port}`, {
      auth: { token: signAccessToken('cust-1', UserRole.customer) },
    });
    const riderClient = ioc(`http://localhost:${port}`, {
      auth: { token: signAccessToken('rider-1', UserRole.rider) },
    });
    clients.push(ownerClient, custClient, riderClient);

    await Promise.all([
      new Promise<void>((r) => ownerClient.on('connect', r)),
      new Promise<void>((r) => custClient.on('connect', r)),
      new Promise<void>((r) => riderClient.on('connect', r)),
    ]);

    const ownerEvent = new Promise<Record<string, unknown>>((resolve) =>
      ownerClient.on('order:new', resolve)
    );
    const custEvent = new Promise<Record<string, unknown>>((resolve) =>
      custClient.on('order:status', resolve)
    );
    const riderEvent = new Promise<Record<string, unknown>>((resolve) =>
      riderClient.on('delivery:available', resolve)
    );

    emitOrderNew('owner-1', {
      orderId: 'ord-1',
      restaurantId: 'rest-1',
      total: 610,
      placedAt: new Date(),
    });
    emitOrderStatus('cust-1', {
      orderId: 'ord-1',
      status: OrderStatus.ACCEPTED,
      updatedAt: new Date().toISOString(),
    });
    emitDeliveryAvailable({ orderId: 'ord-1', restaurantId: 'rest-1' });

    expect((await ownerEvent).orderId).toBe('ord-1');
    expect((await custEvent).status).toBe(OrderStatus.ACCEPTED);
    expect((await riderEvent).orderId).toBe('ord-1');
  });
});
