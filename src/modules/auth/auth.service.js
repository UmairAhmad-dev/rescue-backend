import bcrypt from "bcrypt";
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";
import { signToken } from "../../utils/jwt.js";

const SALT_ROUNDS = 12;

const userSelect = {
  id: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
};

export const registerCitizen = async (input) => {
  const email = input.email.toLowerCase().trim();
  const phone = input.phone.trim();

  const existingUser = await prisma.user.findFirst({
    where: { OR: [{ email }, { phone }] },
    select: { email: true, phone: true },
  });

  if (existingUser) {
    if (existingUser.email === email) {
      throw ApiError.conflict("This email address is already registered", "EMAIL_ALREADY_EXISTS");
    }
    throw ApiError.conflict("This phone number is already registered", "PHONE_ALREADY_EXISTS");
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email,
      phone,
      passwordHash,
      role: "CITIZEN",
      citizen: {
        create: {
          fullName: input.fullName.trim(),
          address: input.address.trim(),
          emergencyContactNumber: input.emergencyContactNumber?.trim() || null,
        },
      },
    },
    select: {
      ...userSelect,
      citizen: {
        select: { id: true, fullName: true, address: true, emergencyContactNumber: true },
      },
    },
  });

  return { user, token: signToken(user) };
};

export const loginCitizen = async (identifier, password) => {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const normalizedPhone = identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedIdentifier }, { phone: normalizedPhone }],
      role: "CITIZEN",
    },
    include: { citizen: true },
  });

  if (!user) throw ApiError.unauthorized("Invalid email/phone or password", "INVALID_CREDENTIALS");
  if (!user.isActive) throw ApiError.forbidden("Your account is disabled", "ACCOUNT_DISABLED");

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) throw ApiError.unauthorized("Invalid email/phone or password", "INVALID_CREDENTIALS");

  return {
    user: {
      id: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      citizen: user.citizen,
    },
    token: signToken(user),
  };
};

// Admin login: only existing ADMIN accounts are accepted.
export const loginAdmin = async (identifier, password) => {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const normalizedPhone = identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedIdentifier }, { phone: normalizedPhone }],
      role: "ADMIN",
    },
    select: { ...userSelect, passwordHash: true },
  });

  if (!user) throw ApiError.unauthorized("Invalid admin credentials", "INVALID_CREDENTIALS");
  if (!user.isActive) throw ApiError.forbidden("Your administrator account is disabled", "ACCOUNT_DISABLED");

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) throw ApiError.unauthorized("Invalid admin credentials", "INVALID_CREDENTIALS");

  const { passwordHash, ...safeUser } = user;
  return { user: safeUser, token: signToken(user) };
};

// Hospital portal login: only accounts explicitly provisioned with HOSPITAL role are accepted.
// Public registration never creates hospital accounts.
export const loginHospital = async (identifier, password) => {
  const normalizedIdentifier = identifier.trim().toLowerCase();
  const normalizedPhone = identifier.trim();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedIdentifier }, { phone: normalizedPhone }],
      role: "HOSPITAL",
    },
    include: {
      hospitalMembership: {
        select: {
          hospitalId: true,
          staffRole: true,
          hospital: { select: { id: true, name: true, code: true, isActive: true } },
        },
      },
    },
  });

  if (!user) throw ApiError.unauthorized("Invalid hospital credentials", "INVALID_CREDENTIALS");
  if (!user.isActive || !user.hospitalMembership?.hospital?.isActive) {
    throw ApiError.forbidden("This hospital account is disabled or not assigned to an active hospital", "ACCOUNT_DISABLED");
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) throw ApiError.unauthorized("Invalid hospital credentials", "INVALID_CREDENTIALS");

  const { passwordHash, ...safeUser } = user;
  return { user: safeUser, token: signToken(user) };
};
