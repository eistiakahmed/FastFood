import 'dotenv/config';
import bcrypt from 'bcrypt';
import { PrismaClient, DiscountType, UserRole } from '@prisma/client';

if (process.env.NODE_ENV === 'production') {
  throw new Error('Refusing to seed a production database');
}

const prisma = new PrismaClient();
const SALT_ROUNDS = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);

async function main(): Promise<void> {
  const defaultPassword = await bcrypt.hash('FoodNest@123', SALT_ROUNDS);

  // 1. Seed Users (Admin, Owner, Customer, Rider)
  await prisma.user.upsert({
    where: { email: 'admin@foodnest.example' },
    update: {},
    create: {
      name: 'Platform Admin',
      email: 'admin@foodnest.example',
      phone: '01700000001',
      passwordHash: defaultPassword,
      role: UserRole.admin,
    },
  });

  const owner = await prisma.user.upsert({
    where: { email: 'owner@foodnest.example' },
    update: {},
    create: {
      name: 'Karim Owner',
      email: 'owner@foodnest.example',
      phone: '01700000002',
      passwordHash: defaultPassword,
      role: UserRole.owner,
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@foodnest.example' },
    update: {},
    create: {
      name: 'Rahim Customer',
      email: 'customer@foodnest.example',
      phone: '01700000003',
      passwordHash: defaultPassword,
      role: UserRole.customer,
    },
  });

  const existingAddress = await prisma.address.findFirst({
    where: { userId: customer.id, isDefault: true },
  });
  if (!existingAddress) {
    await prisma.address.create({
      data: {
        userId: customer.id,
        label: 'Home',
        addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
        lat: 23.7461,
        lng: 90.3742,
        isDefault: true,
      },
    });
  }

  const rider = await prisma.user.upsert({
    where: { email: 'rider@foodnest.example' },
    update: {},
    create: {
      name: 'Sajib Rider',
      email: 'rider@foodnest.example',
      phone: '01700000004',
      passwordHash: defaultPassword,
      role: UserRole.rider,
    },
  });

  await prisma.riderProfile.upsert({
    where: { userId: rider.id },
    update: {},
    create: {
      userId: rider.id,
      vehicleType: 'bike',
      isAvailable: true,
      currentLat: 23.7515,
      currentLng: 90.382,
    },
  });

  // 2. Seed Categories
  const categoryNames = ['Biryani', 'Burgers', 'Pizza', 'Drinks'];
  const categories = await Promise.all(
    categoryNames.map((name) =>
      prisma.category.upsert({
        where: { name },
        update: {},
        create: { name },
      })
    )
  );
  const categoryMap = new Map(categories.map((c) => [c.name, c.id]));

  // 3. Seed Sample Approved & Open Restaurants + Menu Items
  const restaurantsData = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Kacchi Bhai',
      description: 'Authentic Dhaka-style Kacchi Biryani and traditional platters.',
      address: 'Satmasjid Road, Dhanmondi, Dhaka',
      lat: 23.7465,
      lng: 90.376,
      items: [
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
          name: 'Kacchi Biryani',
          description: 'Basmati rice with tender mutton and saffron',
          price: 350.0,
          category: 'Biryani',
        },
        {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
          name: 'Borhani',
          description: 'Spiced yogurt drink',
          price: 70.0,
          category: 'Drinks',
        },
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Burger Lab',
      description: 'Smash burgers, crispy fries, and house shakes.',
      address: 'Banani Road 11, Dhaka',
      lat: 23.7937,
      lng: 90.4066,
      items: [
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
          name: 'Double Smash Burger',
          description: 'Two seared beef patties with cheddar and house sauce',
          price: 420.0,
          category: 'Burgers',
        },
        {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
          name: 'Classic Pepperoni Pizza',
          description: '10-inch hand-tossed pepperoni pizza',
          price: 650.0,
          category: 'Pizza',
        },
      ],
    },
  ];

  for (const r of restaurantsData) {
    await prisma.restaurant.upsert({
      where: { id: r.id },
      update: {},
      create: {
        id: r.id,
        ownerId: owner.id,
        name: r.name,
        description: r.description,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        isOpen: true,
        isApproved: true,
      },
    });

    for (const item of r.items) {
      const categoryId = categoryMap.get(item.category);
      if (!categoryId) continue;

      await prisma.menuItem.upsert({
        where: { id: item.id },
        update: {},
        create: {
          id: item.id,
          restaurantId: r.id,
          categoryId,
          name: item.name,
          description: item.description,
          price: item.price,
          isAvailable: true,
        },
      });
    }
  }

  // 4. Seed Sample Coupon
  await prisma.coupon.upsert({
    where: { code: 'WELCOME20' },
    update: {},
    create: {
      code: 'WELCOME20',
      discountType: DiscountType.percentage,
      discountValue: 20.0,
      usageLimit: 100,
    },
  });
}

main()
  .catch((err: unknown) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
