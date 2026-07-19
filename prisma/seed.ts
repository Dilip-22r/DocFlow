import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient, Role } from "@prisma/client";
import * as dotenv from "dotenv";

dotenv.config();

// Use the DIRECT (unpooled) connection for seeding — pooled connections
// can break prepared statements during seed operations
const adapter = new PrismaNeon({
  connectionString: process.env.DIRECT_URL!,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding database...");

  const users = [
    { name: "Alice Author", email: "alice@example.com", role: Role.AUTHOR },
    { name: "Bob Reviewer", email: "bob@example.com", role: Role.REVIEWER },
    { name: "Admin User", email: "admin@example.com", role: Role.ADMIN },
    { name: "Victor Viewer", email: "viewer@example.com", role: Role.VIEWER },
  ];

  for (const user of users) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { name: user.name, role: user.role },
      create: user,
    });
    console.log(`  ✓ ${user.role}: ${user.email}`);
  }

  console.log("Seeding complete.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
