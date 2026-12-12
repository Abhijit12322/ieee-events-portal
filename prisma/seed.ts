import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { INITIAL_IEEE_EVENTS } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = "admin@ieeedibrugarh.org";
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });

  if (!admin) {
    const passwordHash = await bcrypt.hash("ieee2026admin", 10);
    admin = await prisma.user.create({
      data: {
        name: "IEEE DU Admin",
        email: adminEmail,
        passwordHash,
        role: "ADMIN",
      },
    });
    console.log("Created default admin user:", adminEmail);
  }

  const existingCount = await prisma.event.count();
  if (existingCount === 0) {
    for (const item of INITIAL_IEEE_EVENTS) {
      const created = await prisma.event.create({
        data: {
          ...item,
          images: [],
          createdById: admin.id,
          updatedById: admin.id,
        },
      });
      await prisma.auditLog.create({
        data: {
          action: "SEED",
          entityType: "EVENT",
          entityId: created.id,
          entityTitle: created.title,
          userId: admin.id,
          userName: admin.name,
          userEmail: admin.email,
          changes: { note: "Initial import from IEEE Events PDF (2023-2026)" },
        },
      });
    }
    console.log(`Seeded ${INITIAL_IEEE_EVENTS.length} IEEE events.`);
  } else {
    console.log(`Database already has ${existingCount} events. Skipping seed.`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
