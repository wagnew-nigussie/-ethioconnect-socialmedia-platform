import "dotenv/config";
import { execSync } from "node:child_process";

async function main() {
  console.log("[db:reset] dropping schema and re-seeding...");
  execSync("npx prisma migrate reset --force", { stdio: "inherit" });
  execSync("npx prisma db seed", { stdio: "inherit" });
  console.log("[db:reset] done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
