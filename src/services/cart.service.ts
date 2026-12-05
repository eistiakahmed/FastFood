import { env } from '../config/env';
import { cartRepository } from '../repositories/cart.repo';
import { ApiError } from '../utils/ApiError';
import { calculatePriceSummary, roundMoney } from '../utils/pricing';

export const cartService = {
  async getCart(customerId: string) {
    const cart = await cartRepository.findCartWithItems(customerId);
    if (!cart || cart.items.length === 0) {
      return {
        id: cart?.id ?? null,
        restaurant: null,
        items: [],
        subtotal: 0,
        deliveryFee: 0,
        total: 0,
      };
    }

    const items = cart.items.map((item) => {
      const unitPrice = Number(item.menuItem.price);
      return {
        id: item.id,
        menuItemId: item.menuItemId,
        name: item.menuItem.name,
        unitPrice,
        quantity: item.quantity,
        lineTotal: roundMoney(unitPrice * item.quantity),
        isAvailable: item.menuItem.isAvailable,
        imageUrl: item.menuItem.imageUrl,
      };
    });

    const summary = calculatePriceSummary(items, env.DELIVERY_FEE);

    return {
      id: cart.id,
      restaurant: cart.restaurant,
      items,
      subtotal: summary.subtotal,
      deliveryFee: summary.deliveryFee,
      total: summary.total,
    };
  },

  async addItem(
    customerId: string,
    input: { menuItemId: string; quantity: number; clearCart: boolean }
  ) {
    const menuItem = await cartRepository.findMenuItemForCart(input.menuItemId);
    if (!menuItem || menuItem.restaurant.deletedAt || !menuItem.restaurant.isApproved) {
      throw new ApiError(404, 'Menu item not found');
    }
    if (!menuItem.restaurant.isOpen) {
      throw new ApiError(409, 'Restaurant is currently closed');
    }
    if (!menuItem.isAvailable) {
      throw new ApiError(409, `${menuItem.name} is currently unavailable`);
    }

    const cart = await cartRepository.findOrCreateCart(customerId);
    const hasDifferentRestaurant =
      cart._count.items > 0 &&
      cart.restaurantId !== null &&
      cart.restaurantId !== menuItem.restaurantId;

    if (hasDifferentRestaurant && !input.clearCart) {
      throw new ApiError(409, 'Cart contains items from another restaurant');
    }

    await cartRepository.addItem({
      cartId: cart.id,
      restaurantId: menuItem.restaurantId,
      menuItemId: input.menuItemId,
      quantity: input.quantity,
      clearExisting: hasDifferentRestaurant && input.clearCart,
    });

    return this.getCart(customerId);
  },

  async updateItemQuantity(customerId: string, itemId: string, quantity: number) {
    const item = await cartRepository.findCartItemWithCart(itemId);
    if (!item) {
      throw new ApiError(404, 'Cart item not found');
    }
    if (item.cart.customerId !== customerId) {
      throw new ApiError(403, 'Access denied');
    }

    await cartRepository.updateItemQuantity(itemId, quantity);
    return this.getCart(customerId);
  },

  async removeItem(customerId: string, itemId: string) {
    const item = await cartRepository.findCartItemWithCart(itemId);
    if (!item) {
      throw new ApiError(404, 'Cart item not found');
    }
    if (item.cart.customerId !== customerId) {
      throw new ApiError(403, 'Access denied');
    }

    await cartRepository.removeItemAndSyncCart(itemId, item.cart.id);
    return this.getCart(customerId);
  },
};
