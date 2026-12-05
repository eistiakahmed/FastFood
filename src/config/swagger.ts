const ok = (description: string) => ({ '200': { description } });
const created = (description: string) => ({ '201': { description } });
const jsonBody = (schemaRef: string) => ({
  required: true,
  content: { 'application/json': { schema: { $ref: `#/components/schemas/${schemaRef}` } } },
});
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } };
const orderIdParam = {
  name: 'orderId',
  in: 'path',
  required: true,
  schema: { type: 'string', format: 'uuid' },
};

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'FoodNest Backend API',
    version: '1.0.0',
    description:
      'Production-grade Online Food Delivery Platform API (Node.js, TypeScript, Express, PostgreSQL, Prisma, Redis, Socket.IO).',
  },
  servers: [{ url: '/api/v1', description: 'API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      RegisterRequest: {
        type: 'object',
        required: ['name', 'email', 'phone', 'password'],
        properties: {
          name: { type: 'string', example: 'Rahim Uddin' },
          email: { type: 'string', format: 'email', example: 'rahim@example.com' },
          phone: { type: 'string', example: '01712345678' },
          password: { type: 'string', example: 'Strong@123' },
          role: { type: 'string', enum: ['customer', 'owner', 'rider'], default: 'customer' },
        },
      },
      LoginRequest: {
        type: 'object',
        required: ['password'],
        properties: {
          email: { type: 'string', format: 'email' },
          phone: { type: 'string', example: '01712345678' },
          password: { type: 'string', example: 'Strong@123' },
        },
      },
      CreateRestaurantRequest: {
        type: 'object',
        required: ['name', 'address'],
        properties: {
          name: { type: 'string', example: 'Kacchi Bhai' },
          description: { type: 'string' },
          address: { type: 'string', example: 'Satmasjid Road, Dhanmondi' },
          lat: { type: 'number', example: 23.7465 },
          lng: { type: 'number', example: 90.376 },
        },
      },
      CreateMenuItemRequest: {
        type: 'object',
        required: ['categoryId', 'name', 'price'],
        properties: {
          categoryId: { type: 'string', format: 'uuid' },
          name: { type: 'string', example: 'Kacchi Biryani' },
          price: { type: 'number', example: 350 },
          imageUrl: { type: 'string', format: 'uri' },
        },
      },
      AddCartItemRequest: {
        type: 'object',
        required: ['menuItemId', 'quantity'],
        properties: {
          menuItemId: { type: 'string', format: 'uuid' },
          quantity: { type: 'integer', minimum: 1, maximum: 50, example: 2 },
          clearCart: { type: 'boolean', default: false },
        },
      },
      PlaceOrderRequest: {
        type: 'object',
        required: ['cartId', 'addressId', 'paymentMethod'],
        properties: {
          cartId: { type: 'string', format: 'uuid' },
          addressId: { type: 'string', format: 'uuid' },
          paymentMethod: { type: 'string', enum: ['cod', 'bkash', 'card'] },
          couponCode: { type: 'string', example: 'WELCOME20' },
        },
      },
      CreateReviewRequest: {
        type: 'object',
        required: ['rating'],
        properties: {
          rating: { type: 'integer', minimum: 1, maximum: 5, example: 5 },
          comment: { type: 'string', example: 'Delicious food and fast delivery!' },
        },
      },
      CreateCouponRequest: {
        type: 'object',
        required: ['code', 'discountType', 'discountValue'],
        properties: {
          code: { type: 'string', example: 'WELCOME20' },
          discountType: { type: 'string', enum: ['percentage', 'fixed'] },
          discountValue: { type: 'number', example: 20 },
          usageLimit: { type: 'integer', example: 100 },
        },
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: { tags: ['System'], summary: 'Health check (app, DB, Redis)', security: [], responses: ok('Healthy') },
    },
    '/auth/register': {
      post: { tags: ['Auth'], summary: 'Register customer, owner, or rider', security: [], requestBody: jsonBody('RegisterRequest'), responses: created('Registered') },
    },
    '/auth/login': {
      post: { tags: ['Auth'], summary: 'Login with email or phone', security: [], requestBody: jsonBody('LoginRequest'), responses: ok('Logged in') },
    },
    '/auth/refresh': {
      post: { tags: ['Auth'], summary: 'Rotate refresh token', security: [], responses: ok('Token refreshed') },
    },
    '/auth/logout': {
      post: { tags: ['Auth'], summary: 'Invalidate refresh token', responses: ok('Logged out') },
    },
    '/users/me': {
      get: { tags: ['Users'], summary: 'Get own profile', responses: ok('Profile') },
      patch: { tags: ['Users'], summary: 'Update name or phone', responses: ok('Updated') },
    },
    '/addresses': {
      post: { tags: ['Addresses'], summary: 'Add delivery address (Customer)', responses: created('Address added') },
      get: { tags: ['Addresses'], summary: 'List own addresses (Customer)', responses: ok('Addresses') },
    },
    '/categories': {
      get: { tags: ['Categories'], summary: 'List food categories', responses: ok('Categories') },
      post: { tags: ['Categories'], summary: 'Create category (Admin)', responses: created('Category created') },
    },
    '/restaurants': {
      get: { tags: ['Restaurants'], summary: 'Search/list restaurants (cached)', responses: ok('Restaurants') },
      post: { tags: ['Restaurants'], summary: 'Create restaurant (Owner)', requestBody: jsonBody('CreateRestaurantRequest'), responses: created('Restaurant created') },
    },
    '/restaurants/{id}': {
      get: { tags: ['Restaurants'], summary: 'Get restaurant details', parameters: [idParam], responses: ok('Restaurant') },
      patch: { tags: ['Restaurants'], summary: 'Update restaurant / toggle isOpen', parameters: [idParam], responses: ok('Updated') },
    },
    '/restaurants/{id}/menu': {
      get: { tags: ['Menu Items'], summary: 'Get menu grouped by category (cached)', parameters: [idParam], responses: ok('Menu') },
    },
    '/restaurants/{id}/menu-items': {
      post: { tags: ['Menu Items'], summary: 'Add menu item (Owner)', parameters: [idParam], requestBody: jsonBody('CreateMenuItemRequest'), responses: created('Item added') },
    },
    '/menu-items/{id}': {
      patch: { tags: ['Menu Items'], summary: 'Update menu item (Owner)', parameters: [idParam], responses: ok('Updated') },
      delete: { tags: ['Menu Items'], summary: 'Soft-delete menu item (Owner)', parameters: [idParam], responses: ok('Deleted') },
    },
    '/uploads': {
      post: {
        tags: ['Uploads'],
        summary: 'Upload menu/restaurant image (Owner/Admin)',
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                required: ['image'],
                properties: { image: { type: 'string', format: 'binary' } },
              },
            },
          },
        },
        responses: created('Uploaded'),
      },
    },
    '/cart': {
      get: { tags: ['Cart'], summary: 'View cart with server-calculated totals', responses: ok('Cart') },
    },
    '/cart/items': {
      post: { tags: ['Cart'], summary: 'Add item to cart (single-restaurant rule)', requestBody: jsonBody('AddCartItemRequest'), responses: created('Item added') },
    },
    '/cart/items/{id}': {
      patch: { tags: ['Cart'], summary: 'Update cart item quantity', parameters: [idParam], responses: ok('Updated') },
      delete: { tags: ['Cart'], summary: 'Remove cart item', parameters: [idParam], responses: ok('Removed') },
    },
    '/orders': {
      post: { tags: ['Orders'], summary: 'Place order atomically from cart (supports Idempotency-Key)', requestBody: jsonBody('PlaceOrderRequest'), responses: created('Order placed') },
      get: { tags: ['Orders'], summary: 'List my orders (Customer) or restaurant orders (Owner)', responses: ok('Orders') },
    },
    '/orders/{id}': {
      get: { tags: ['Orders'], summary: 'Get scoped order details', parameters: [idParam], responses: ok('Order') },
    },
    '/orders/{id}/status': {
      patch: { tags: ['Orders'], summary: 'Transition order status', parameters: [idParam], responses: ok('Status updated') },
    },
    '/orders/{id}/payment': {
      post: { tags: ['Payments'], summary: 'Initiate/confirm online payment (bKash or card)', parameters: [idParam], responses: ok('Payment initiated or confirmed') },
    },
    '/payments/bkash/callback': {
      get: { tags: ['Payments'], summary: 'bKash Tokenized Checkout callback (server-side execute & verify)', security: [], responses: ok('bKash payment verified') },
    },
    '/orders/{id}/reviews': {
      post: { tags: ['Reviews'], summary: 'Review delivered order', parameters: [idParam], requestBody: jsonBody('CreateReviewRequest'), responses: created('Review submitted') },
    },
    '/restaurants/{id}/reviews': {
      get: { tags: ['Reviews'], summary: 'List restaurant reviews', parameters: [idParam], responses: ok('Reviews') },
    },
    '/coupons': {
      post: { tags: ['Coupons'], summary: 'Create coupon (Admin)', requestBody: jsonBody('CreateCouponRequest'), responses: created('Coupon created') },
    },
    '/coupons/validate': {
      post: { tags: ['Coupons'], summary: 'Validate coupon against active cart', responses: ok('Coupon valid') },
    },
    '/deliveries/available': {
      get: { tags: ['Deliveries'], summary: 'List orders ready for pickup (Rider)', responses: ok('Available orders') },
    },
    '/deliveries/{orderId}/accept': {
      post: { tags: ['Deliveries'], summary: 'Claim order for delivery (race-safe)', parameters: [orderIdParam], responses: created('Assigned') },
    },
    '/deliveries/{id}/status': {
      patch: { tags: ['Deliveries'], summary: 'Update delivery status (picked_up -> delivered)', parameters: [idParam], responses: ok('Updated') },
    },
    '/riders/me/availability': {
      patch: { tags: ['Riders'], summary: 'Toggle availability and update coordinates', responses: ok('Updated') },
    },
    '/admin/orders': {
      get: { tags: ['Admin'], summary: 'List all platform orders (Admin)', responses: ok('Orders') },
    },
    '/admin/users/{id}/status': {
      patch: { tags: ['Admin'], summary: 'Block or unblock user (Admin)', parameters: [idParam], responses: ok('Updated') },
    },
    '/admin/restaurants/{id}/approve': {
      patch: { tags: ['Admin'], summary: 'Approve or unapprove restaurant (Admin)', parameters: [idParam], responses: ok('Updated') },
    },
  },
};
