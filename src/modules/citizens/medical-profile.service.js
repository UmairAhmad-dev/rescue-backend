
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const medicalProfileSelect = {
  id: true,
  bloodGroup: true,
  conditions: true,
  allergies: true,
  medications: true,
  medicalNotes: true,
  createdAt: true,
  updatedAt: true,
};

const getCitizenId = async (userId) => {
  const citizen = await prisma.citizen.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!citizen) {
    throw ApiError.notFound(
      "Citizen profile not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  return citizen.id;
};

export const getMedicalProfile = async (userId) => {
  const citizenId = await getCitizenId(userId);

  return prisma.medicalProfile.findUnique({
    where: { citizenId },
    select: medicalProfileSelect,
  });
};

export const saveMedicalProfile = async (userId, input) => {
  const citizenId = await getCitizenId(userId);

  const data = {};

  if (input.bloodGroup !== undefined) {
    data.bloodGroup = input.bloodGroup || null;
  }

  if (input.conditions !== undefined) {
    data.conditions = input.conditions;
  }

  if (input.allergies !== undefined) {
    data.allergies = input.allergies;
  }

  if (input.medications !== undefined) {
    data.medications = input.medications;
  }

  if (input.medicalNotes !== undefined) {
    data.medicalNotes = input.medicalNotes || null;
  }

  if (Object.keys(data).length === 0) {
    throw ApiError.badRequest(
      "No medical information was provided",
      "NO_CHANGES"
    );
  }

  return prisma.medicalProfile.upsert({
    where: { citizenId },
    create: {
      citizenId,
      ...data,
    },
    update: data,
    select: medicalProfileSelect,
  });
};

export const deleteMedicalProfile = async (userId) => {
  const citizenId = await getCitizenId(userId);

  const existing = await prisma.medicalProfile.findUnique({
    where: { citizenId },
    select: { id: true },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Medical profile not found",
      "MEDICAL_PROFILE_NOT_FOUND"
    );
  }

  await prisma.medicalProfile.delete({
    where: { citizenId },
  });

  return { message: "Medical profile deleted successfully" };
};
