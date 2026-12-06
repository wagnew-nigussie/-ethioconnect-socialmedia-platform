import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import "dotenv/config";

async function main() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
  const prisma = new PrismaClient({ adapter });

  const userCount = await prisma.user.count();
  const sessionCount = await prisma.session.count();
  const users = await prisma.user.findMany({
    select: { email: true, username: true, role: true, status: true },
    orderBy: { createdAt: "asc" },
  });

  console.log(`Users: ${userCount}`);
  console.log(`Sessions: ${sessionCount}`);
  console.log("Users in DB:");
  for (const u of users) {
    console.log(` - ${u.email} (${u.username}) ${u.role} ${u.status}`);
  }

  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});