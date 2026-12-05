import { prisma } from '../config/db';

export const categoryRepository = {
  async findAll() {
    return prisma.category.findMany({ orderBy: { name: 'asc' } });
  },

  async findById(id: string) {
    return prisma.category.findUnique({ where: { id } });
  },

  async findByName(name: string) {
    return prisma.category.findFirst({
      where: { name: { equals: name, mode: 'insensitive' } },
    });
  },

  async create(name: string) {
    return prisma.category.create({ data: { name } });
  },
};
