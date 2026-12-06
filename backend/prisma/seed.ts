import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import "dotenv/config";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 10);

  const user = await prisma.user.upsert({
    where: { email: "user@ethioconnect.test" },
    update: {},
    create: {
      email: "user@ethioconnect.test",
      username: "testuser",
      fullName: "Test User",
      displayName: "TestUser",
      passwordHash,
      role: "USER",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@ethioconnect.test" },
    update: {},
    create: {
      email: "admin@ethioconnect.test",
      username: "admin",
      fullName: "Admin User",
      displayName: "Admin",
      passwordHash,
      role: "PLATFORM_ADMIN",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });

  console.log("Seeded users:");
  console.log(" - user:", user.id, user.email, user.role);
  console.log(" - admin:", admin.id, admin.email, admin.role);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });