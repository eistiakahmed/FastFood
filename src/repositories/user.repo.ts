import { UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/db';

const publicUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
} as const;

export type PublicUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
};

export interface CreateUserInput {
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
}

export const userRepository = {
  async findByEmail(email: string): Promise<{ id: string } | null> {
    return prisma.user.findUnique({ where: { email }, select: { id: true } });
  },

  async findByPhone(phone: string): Promise<{ id: string } | null> {
    return prisma.user.findUnique({ where: { phone }, select: { id: true } });
  },

  async findByEmailOrPhoneWithPassword(email?: string, phone?: string) {
    return prisma.user.findFirst({
      where: email ? { email } : { phone },
      select: {
        ...publicUserSelect,
        passwordHash: true,
      },
    });
  },

  async findAuthStateById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, status: true },
    });
  },

  async findById(id: string): Promise<PublicUser | null> {
    return prisma.user.findUnique({
      where: { id },
      select: publicUserSelect,
    });
  },

  async createUser(input: CreateUserInput): Promise<PublicUser> {
    return prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: input.name,
          email: input.email,
          phone: input.phone,
          passwordHash: input.passwordHash,
          role: input.role,
        },
        select: publicUserSelect,
      });

      if (input.role === UserRole.rider) {
        await tx.riderProfile.create({ data: { userId: user.id } });
      }

      return user;
    });
  },

  async updateProfile(id: string, data: { name?: string; phone?: string }): Promise<PublicUser> {
    return prisma.user.update({
      where: { id },
      data,
      select: publicUserSelect,
    });
  },
};
