import "dotenv/config";
import bcrypt from "bcrypt";
import prisma from "../src/config/prisma.js";

const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
const phone = process.env.ADMIN_PHONE?.trim();
const password = process.env.ADMIN_PASSWORD;

try {
  if (!email || !phone || !password) {
    throw new Error("Admin details are incomplete.");
  }

  if (password.length < 12 || password.length > 72) {
    throw new Error("Password must contain 12 to 72 characters.");
  }

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { phone }]
    }
  });

  if (existing) {
    throw new Error("This email or phone number is already registered. No account was created.");
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.create({
    data: {
      email,
      phone,
      passwordHash,
      role: "ADMIN",
      isActive: true
    },
    select: {
      id: true,
      email: true,
      phone: true,
      role: true,
      isActive: true
    }
  });

  console.log("\nAdministrator created successfully:");
  console.log(admin);
} catch (error) {
  console.error("\nAdmin creation failed:", error.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
