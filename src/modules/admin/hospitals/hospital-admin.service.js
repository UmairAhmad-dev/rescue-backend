import bcrypt from "bcrypt";
import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";

export const listHospitals = async () => prisma.hospital.findMany({
  where: { isActive: true },
  select: { id: true, name: true, code: true, address: true, phone: true, totalBeds: true, availableBeds: true },
  orderBy: { name: "asc" },
});

export const createHospitalWithAdmin = async (input) => {
  const name = String(input.name || "").trim();
  const code = String(input.code || "").trim().toUpperCase();
  const address = String(input.address || "").trim();
  const email = String(input.email || "").trim().toLowerCase();
  const phone = String(input.phone || "").trim();
  const password = String(input.password || "");
  if (!name || !code || !address || !email || !phone || password.length < 8 || password.length > 72) {
    throw ApiError.badRequest("Provide hospital name, code, address, staff email, phone and a password of 8–72 characters", "INVALID_HOSPITAL_INPUT");
  }
  const existing = await prisma.user.findFirst({ where: { OR: [{ email }, { phone }] }, select: { id: true } });
  if (existing) throw ApiError.conflict("The staff email or phone is already registered", "ACCOUNT_ALREADY_EXISTS");
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    return await prisma.$transaction(async tx => {
      const hospital = await tx.hospital.create({ data: { name, code, address, phone, email } });
      const user = await tx.user.create({
        data: { email, phone, passwordHash, role: "HOSPITAL" },
        select: { id: true, email: true, phone: true, role: true },
      });
      await tx.hospitalUser.create({ data: { userId: user.id, hospitalId: hospital.id, staffRole: "ADMIN" } });
      return { hospital, staffAccount: user };
    });
  } catch (error) {
    if (error.code === "P2002") throw ApiError.conflict("A hospital with this code or account details already exists", "HOSPITAL_ALREADY_EXISTS");
    throw error;
  }
};

export const assignEmergencyToHospital = async (emergencyIdentifier, hospitalId, adminId) => {
  const [emergency, hospital] = await Promise.all([
    prisma.emergency.findFirst({ where: { OR: [{ id: emergencyIdentifier }, { referenceNumber: emergencyIdentifier }] }, select: { id: true, referenceNumber: true } }),
    prisma.hospital.findFirst({ where: { id: hospitalId, isActive: true }, select: { id: true, name: true } }),
  ]);
  if (!emergency) throw ApiError.notFound("Emergency not found", "EMERGENCY_NOT_FOUND");
  if (!hospital) throw ApiError.notFound("Active hospital not found", "HOSPITAL_NOT_FOUND");
  const existing = await prisma.hospitalHandover.findUnique({ where: { emergencyId: emergency.id } });
  if (existing) throw ApiError.conflict("This emergency already has a hospital handover", "HANDOVER_ALREADY_ASSIGNED");
  return prisma.hospitalHandover.create({ data: { emergencyId: emergency.id, hospitalId, assignedBy: adminId } });
};
