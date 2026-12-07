import "dotenv/config";
import path from "node:path";
import fs from "node:fs/promises";
import { prisma } from "../src/db/prisma.ts";

const ROOT = path.resolve(process.cwd(), "uploads");

type Bucket = "avatars" | "covers" | "posts";

async function listFiles(bucket: Bucket): Promise<string[]> {
  const dir = path.join(ROOT, bucket);
  try {
    const entries = await fs.readdir(dir);
    return entries.filter((f) => !f.startsWith("."));
  } catch {
    return [];
  }
}

async function sweepBucket(bucket: Bucket): Promise<number> {
  const files = await listFiles(bucket);
  let removed = 0;

  for (const fileName of files) {
    const url = `/uploads/${bucket}/${fileName}`;
    let exists = false;

    if (bucket === "avatars") {
      exists = !!(await prisma.user.findFirst({ where: { profilePhotoUrl: url }, select: { id: true } }));
    } else if (bucket === "covers") {
      exists = !!(await prisma.user.findFirst({ where: { coverPhotoUrl: url }, select: { id: true } }));
    } else {
      exists = !!(await prisma.postMedia.findFirst({ where: { url }, select: { id: true } }));
    }

    if (!exists) {
      const diskPath = path.join(ROOT, bucket, fileName);
      await fs.unlink(diskPath);
      removed += 1;
      console.log(`[media:sweep] removed orphan: ${url}`);
    }
  }

  return removed;
}

async function main() {
  console.log("[media:sweep] scanning uploads/...");
  const avatars = await sweepBucket("avatars");
  const covers = await sweepBucket("covers");
  const posts = await sweepBucket("posts");
  console.log(`[media:sweep] done. removed avatars=${avatars} covers=${covers} posts=${posts}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});