import { prisma } from '../config/db';

export const cartRepository = {
  async findMenuItemForCart(menuItemId: string) {
    return prisma.menuItem.findFirst({
      where: { id: menuItemId, deletedAt: null },
      include: {
        restaurant: {
          select: { id: true, name: true, isApproved: true, isOpen: true, deletedAt: true },
        },
      },
    });
  },

  async findCartWithItems(customerId: string) {
    return prisma.cart.findUnique({
      where: { customerId },
      include: {
        restaurant: { select: { id: true, name: true, isOpen: true } },
        items: {
          include: {
            menuItem: {
              select: { id: true, name: true, price: true, isAvailable: true, imageUrl: true },
            },
          },
          orderBy: { id: 'asc' },
        },
      },
    });
  },

  async findOrCreateCart(customerId: string) {
    return prisma.cart.upsert({
      where: { customerId },
      update: {},
      create: { customerId },
      include: { _count: { select: { items: true } } },
    });
  },

  async addItem(params: {
    cartId: string;
    restaurantId: string;
    menuItemId: string;
    quantity: number;
    clearExisting: boolean;
  }) {
    return prisma.$transaction(async (tx) => {
      if (params.clearExisting) {
        await tx.cartItem.deleteMany({ where: { cartId: params.cartId } });
      }

      await tx.cart.update({
        where: { id: params.cartId },
        data: { restaurantId: params.restaurantId },
      });

      return tx.cartItem.upsert({
        where: {
          cartId_menuItemId: { cartId: params.cartId, menuItemId: params.menuItemId },
        },
        update: { quantity: { increment: params.quantity } },
        create: {
          cartId: params.cartId,
          menuItemId: params.menuItemId,
          quantity: params.quantity,
        },
      });
    });
  },

  async findCartItemWithCart(itemId: string) {
    return prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: { select: { id: true, customerId: true } } },
    });
  },

  async updateItemQuantity(itemId: string, quantity: number) {
    return prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity },
    });
  },

  async removeItemAndSyncCart(itemId: string, cartId: string) {
    return prisma.$transaction(async (tx) => {
      await tx.cartItem.delete({ where: { id: itemId } });
      const remaining = await tx.cartItem.count({ where: { cartId } });
      if (remaining === 0) {
        await tx.cart.update({
          where: { id: cartId },
          data: { restaurantId: null },
        });
      }
    });
  },
};
