import request from 'supertest';
import { UserRole, UserStatus } from '@prisma/client';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://foodnest:foodnest_pass@localhost:5433/foodnest';
process.env.REDIS_URL = 'redis://localhost:6380';
process.env.JWT_ACCESS_SECRET = 'test_access_secret_min_16';
process.env.JWT_REFRESH_SECRET = 'test_refresh_secret_min_16';

jest.mock('../../src/config/redis', () => ({
  redis: { status: 'ready', connect: jest.fn() },
  checkRedisHealth: jest.fn(async () => 'up'),
  disconnectRedis: jest.fn(),
}));

jest.mock('../../src/repositories/user.repo', () => ({
  userRepository: {
    findAuthStateById: jest.fn(),
  },
}));

jest.mock('../../src/services/upload.service', () => ({
  uploadService: {
    uploadImage: jest.fn(),
  },
}));

import app from '../../src/app';
import { signAccessToken } from '../../src/utils/jwt';
import { userRepository } from '../../src/repositories/user.repo';
import { uploadService } from '../../src/services/upload.service';

const mockUserRepo = userRepository as jest.Mocked<typeof userRepository>;
const mockUploadService = uploadService as jest.Mocked<typeof uploadService>;

describe('Uploads (Multer + Cloudinary)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('POST /api/v1/uploads rejects customer role (403)', async () => {
    const token = signAccessToken('cust-1', UserRole.customer);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'cust-1',
      role: UserRole.customer,
      status: UserStatus.active,
    });

    const res = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('fake-img'), { filename: 'dish.png', contentType: 'image/png' });

    expect(res.status).toBe(403);
  });

  test('POST /api/v1/uploads rejects invalid MIME type (400)', async () => {
    const token = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });

    const res = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('hello'), { filename: 'doc.txt', contentType: 'text/plain' });

    expect(res.status).toBe(400);
  });

  test('POST /api/v1/uploads uploads valid image for owner (201)', async () => {
    const token = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });
    mockUploadService.uploadImage.mockResolvedValue({
      url: 'https://res.cloudinary.com/demo/image/upload/v1/foodnest/menu-items/biryani.png',
      publicId: 'foodnest/menu-items/biryani',
    });

    const res = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', Buffer.from('fake-png-bytes'), {
        filename: 'biryani.png',
        contentType: 'image/png',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.url).toContain('cloudinary.com');
  });

  test('POST /api/v1/uploads returns 413 when file exceeds 5MB', async () => {
    const token = signAccessToken('owner-1', UserRole.owner);
    mockUserRepo.findAuthStateById.mockResolvedValue({
      id: 'owner-1',
      role: UserRole.owner,
      status: UserStatus.active,
    });

    const oversized = Buffer.alloc(5 * 1024 * 1024 + 1);
    const res = await request(app)
      .post('/api/v1/uploads')
      .set('Authorization', `Bearer ${token}`)
      .attach('image', oversized, { filename: 'huge.png', contentType: 'image/png' });

    expect(res.status).toBe(413);
    expect(res.body.message).toBe('File size exceeds 5MB limit');
  });
});
