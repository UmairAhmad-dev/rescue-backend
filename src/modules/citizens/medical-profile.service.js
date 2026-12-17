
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

const VALID_BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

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

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw ApiError.badRequest(
      "Invalid medical profile data",
      "INVALID_MEDICAL_PROFILE"
    );
  }

  const data = {};

  if (input.bloodGroup !== undefined) {
    const bloodGroup = input.bloodGroup?.trim() || null;

    if (
      bloodGroup !== null &&
      !VALID_BLOOD_GROUPS.includes(bloodGroup)
    ) {
      throw ApiError.badRequest(
        "Select a valid blood group",
        "INVALID_BLOOD_GROUP"
      );
    }

    data.bloodGroup = bloodGroup;
  }

  const arrayFields = [
    "conditions",
    "allergies",
    "medications",
  ];

  for (const field of arrayFields) {
    if (input[field] !== undefined) {
      if (
        !Array.isArray(input[field]) ||
        input[field].length > 30 ||
        !input[field].every(
          (value) =>
            typeof value === "string" &&
            value.trim().length >= 1 &&
            value.trim().length <= 100
        )
      ) {
        throw ApiError.badRequest(
          `${field} must contain valid text values`,
          "INVALID_MEDICAL_PROFILE_FIELD"
        );
      }

      data[field] = input[field].map((value) => value.trim());
    }
  }

  if (input.medicalNotes !== undefined) {
    if (
      input.medicalNotes !== null &&
      typeof input.medicalNotes !== "string"
    ) {
      throw ApiError.badRequest(
        "Medical notes must be text",
        "INVALID_MEDICAL_NOTES"
      );
    }

    const medicalNotes = input.medicalNotes?.trim() || null;

    if (medicalNotes && medicalNotes.length > 2000) {
      throw ApiError.badRequest(
        "Medical notes cannot exceed 2000 characters",
        "INVALID_MEDICAL_NOTES"
      );
    }

    data.medicalNotes = medicalNotes;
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

  return {
    message: "Medical profile deleted successfully",
  };
};
