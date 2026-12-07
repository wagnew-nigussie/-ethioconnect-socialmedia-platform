import { PrismaClient } from "../generated/prisma/client.ts";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import "dotenv/config";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  const passwordHash = await bcrypt.hash("Password123!", 12);
  const rl1Hash = await bcrypt.hash("Password1", 12);

  const user = await prisma.user.upsert({
    where: { email: "user@ethioconnect.test" },
    update: { status: "ACTIVE" },
    create: {
      email: "user@ethioconnect.test",
      username: "testuser",
      fullName: "Test User",
      displayName: "TestUser",
      bio: "Exploring EthioConnect from Addis Ababa.",
      location: "Addis Ababa, Ethiopia",
      passwordHash,
      role: "USER",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  const admin = await prisma.user.upsert({
    where: { email: "admin@ethioconnect.test" },
    update: { status: "ACTIVE", role: "PLATFORM_ADMIN" },
    create: {
      email: "admin@ethioconnect.test",
      username: "admin",
      fullName: "Admin User",
      displayName: "EthioConnect Admin",
      bio: "Platform administrator keeping EthioConnect safe.",
      location: "Addis Ababa, Ethiopia",
      passwordHash,
      role: "PLATFORM_ADMIN",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  const moderator = await prisma.user.upsert({
    where: { email: "moderator@ethioconnect.test" },
    update: { status: "ACTIVE", role: "MODERATOR" },
    create: {
      email: "moderator@ethioconnect.test",
      username: "moderator",
      fullName: "Selamawit Tadesse",
      displayName: "Selamawit Mod",
      location: "Addis Ababa, Ethiopia",
      passwordHash,
      role: "MODERATOR",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  const abebe = await prisma.user.upsert({
    where: { email: "abebe@ethioconnect.test" },
    update: { status: "ACTIVE", isCreator: true, role: "CREATOR" },
    create: {
      email: "abebe@ethioconnect.test",
      username: "abebe",
      fullName: "Abebe Kebede",
      displayName: "Abebe Kebede",
      bio: "Musician & creator sharing Ethiopian sounds and stories.",
      location: "Addis Ababa, Ethiopia",
      language: "am",
      passwordHash,
      role: "CREATOR",
      isCreator: true,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  const sara = await prisma.user.upsert({
    where: { email: "sara@ethioconnect.test" },
    update: { status: "ACTIVE", isCreator: true },
    create: {
      email: "sara@ethioconnect.test",
      username: "sara",
      fullName: "Sara Mekonnen",
      displayName: "Sara Mekonnen",
      bio: "Photographer & tech community builder.",
      location: "Hawassa, Ethiopia",
      language: "en",
      passwordHash,
      role: "USER",
      isCreator: true,
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  const rl1 = await prisma.user.upsert({
    where: { username: "rl1" },
    update: { status: "ACTIVE", passwordHash: rl1Hash },
    create: {
      email: "rl1@ethioconnect.test",
      username: "rl1",
      fullName: "Rate Limit Test User",
      displayName: "RL1",
      passwordHash: rl1Hash,
      role: "USER",
      status: "ACTIVE",
      emailVerifiedAt: new Date(),
      termsAcceptedAt: new Date(),
    },
  });

  // Seed initial posts
  await prisma.post.upsert({
    where: { id: "seed_post_abebe_001" },
    update: {},
    create: {
      id: "seed_post_abebe_001",
      authorId: abebe.id,
      text: "ሰላም EthioConnect! Welcome to our community for Ethiopian creators, musicians, and friends. #EthioConnect #AddisAbaba",
      visibility: "PUBLIC",
      hashtags: ["ethioconnect", "addisababa"],
    },
  });

  await prisma.post.upsert({
    where: { id: "seed_post_sara_001" },
    update: {},
    create: {
      id: "seed_post_sara_001",
      authorId: sara.id,
      text: "Morning coffee in Hawassa before building new things today! #Ethiopia #TechET",
      visibility: "PUBLIC",
      hashtags: ["ethiopia", "techet"],
    },
  });

  // Seed default community group
  const group = await prisma.group.upsert({
    where: { slug: "addis-tech-community" },
    update: {},
    create: {
      name: "Addis Tech Community",
      slug: "addis-tech-community",
      description: "Software engineers, designers, and founders across Ethiopia.",
      rules: "1. Be respectful.\n2. Share helpful resources.\n3. No spam.",
      ownerId: sara.id,
      privacy: "PUBLIC",
      membershipRule: "OPEN_TO_ALL",
      memberCount: 2,
    },
  });

  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: sara.id } },
    update: {},
    create: { groupId: group.id, userId: sara.id, role: "ADMIN", status: "ACTIVE" },
  });
  await prisma.groupMember.upsert({
    where: { groupId_userId: { groupId: group.id, userId: abebe.id } },
    update: {},
    create: { groupId: group.id, userId: abebe.id, role: "MEMBER", status: "ACTIVE" },
  });

  // Seed system settings & feature flags
  const defaultSettings = [
    { key: "media.upload.maxImageSizeBytes", value: 10485760, description: "Max image upload size (10 MB)" },
    { key: "media.upload.maxVideoSizeBytes", value: 209715200, description: "Max video upload size (200 MB)" },
    { key: "media.upload.maxAudioSizeBytes", value: 31457280, description: "Max audio upload size (30 MB)" },
    { key: "moderation.autoHideThreshold", value: 5, description: "Distinct user reports before auto-hiding content" },
    { key: "legal.currentTermsVersion", value: "1.0", description: "Current Terms of Service and Privacy Policy version" },
  ];
  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: { key: s.key, value: s.value, description: s.description, updatedById: admin.id },
    });
  }

  const defaultFlags = [
    { key: "reels", description: "Vertical short video reels", isEnabled: true },
    { key: "stories", description: "24-hour expiring stories", isEnabled: true },
    { key: "music_audio", description: "Original audio publishing and playlists", isEnabled: true },
    { key: "messaging", description: "Real-time direct and group messaging", isEnabled: true },
    { key: "groups", description: "Communities and group discussions", isEnabled: true },
    { key: "live_streaming", description: "Live streaming (Release 5)", isEnabled: false },
  ];
  for (const f of defaultFlags) {
    await prisma.featureFlag.upsert({
      where: { key: f.key },
      update: {},
      create: f,
    });
  }

  console.log("Seeded users:", user.username, admin.username, moderator.username, abebe.username, sara.username, rl1.username);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
