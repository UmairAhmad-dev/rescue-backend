
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";
import crypto from "crypto";
import fs from "fs/promises";

const emergencySelect = {
  id: true,
  referenceNumber: true,
  type: true,
  status: true,
  description: true,
  affectedCount: true,
  patientName: true,
  patientAge: true,
  patientNotes: true,
  medicalInfoConsent: true,
  medicalInfoConsentAt: true,
  createdAt: true,
  updatedAt: true,

  locations: {
    orderBy: { recordedAt: "desc" },
    take: 1,
    select: {
      latitude: true,
      longitude: true,
      accuracy: true,
      address: true,
      recordedAt: true,
    },
  },

  images: {
    select: {
      id: true,
      url: true,
      createdAt: true,
    },
  },

  assessment: {
    select: {
      patientConscious: true,
      breathingNormally: true,
      severeBleeding: true,
      immediateDanger: true,
      additionalDetails: true,
      createdAt: true,
    },
  },
};

const removeUploadedFiles = async (files = []) => {
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") {
          console.error("Could not remove uploaded file:", error);
        }
      }
    })
  );
};

const createReferenceNumber = () => {
  const date = new Date()
    .toISOString()
    .slice(0, 10)
    .replaceAll("-", "");

  const random = crypto.randomBytes(4).toString("hex").toUpperCase();

  return `R1122-${date}-${random}`;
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

export const createEmergency = async (userId, input, files = []) => {
  try {
    const citizenId = await getCitizenId(userId);

    if (input.idempotencyKey) {
      const existing = await prisma.emergency.findUnique({
        where: {
          citizenId_idempotencyKey: {
            citizenId,
            idempotencyKey: input.idempotencyKey,
          },
        },
        select: emergencySelect,
      });

      if (existing) {
        await removeUploadedFiles(files);
        return existing;
      }
    }

    const imageRecords = files.map((file) => ({
      url: `/uploads/${file.filename}`,
    }));

    const assessment = input.assessment;
    const hasAssessment =
      assessment && Object.keys(assessment).length > 0;

    const medicalInfoConsent = input.medicalInfoConsent === true;

    return await prisma.emergency.create({
      data: {
        referenceNumber: createReferenceNumber(),
        citizenId,
        type: input.type,
        description: input.description || null,
        affectedCount: input.affectedCount ?? 1,
        patientName: input.patientName || null,
        patientAge: input.patientAge ?? null,
        patientNotes: input.patientNotes || null,
        idempotencyKey: input.idempotencyKey || null,

        medicalInfoConsent,
        medicalInfoConsentAt: medicalInfoConsent
          ? new Date()
          : null,

        locations: {
          create: {
            latitude: input.latitude,
            longitude: input.longitude,
            accuracy: input.accuracy ?? null,
            address: input.address || null,
          },
        },

        ...(hasAssessment
          ? {
              assessment: {
                create: {
                  patientConscious:
                    assessment.patientConscious ?? null,
                  breathingNormally:
                    assessment.breathingNormally ?? null,
                  severeBleeding:
                    assessment.severeBleeding ?? null,
                  immediateDanger:
                    assessment.immediateDanger ?? null,
                  additionalDetails:
                    assessment.additionalDetails || null,
                },
              },
            }
          : {}),

        images: {
          create: imageRecords,
        },
      },

      select: emergencySelect,
    });
  } catch (error) {
    await removeUploadedFiles(files);
    throw error;
  }
};

export const getEmergencyHistory = async (
  userId,
  page = 1,
  limit = 10
) => {
  const citizenId = await getCitizenId(userId);
  const skip = (page - 1) * limit;

  const [emergencies, total] = await prisma.$transaction([
    prisma.emergency.findMany({
      where: { citizenId },
      select: emergencySelect,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),

    prisma.emergency.count({
      where: { citizenId },
    }),
  ]);

  return {
    emergencies,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getEmergencyById = async (userId, emergencyId) => {
  const citizenId = await getCitizenId(userId);

  const emergency = await prisma.emergency.findFirst({
    where: {
      id: emergencyId,
      citizenId,
    },
    select: emergencySelect,
  });

  if (!emergency) {
    throw ApiError.notFound(
      "Emergency request not found",
      "EMERGENCY_NOT_FOUND"
    );
  }

  return emergency;
};

export const getEmergencyStatus = async (userId, emergencyId) => {
  const citizenId = await getCitizenId(userId);

  const emergency = await prisma.emergency.findFirst({
    where: {
      id: emergencyId,
      citizenId,
    },
    select: {
      id: true,
      referenceNumber: true,
      type: true,
      status: true,
      createdAt: true,
      updatedAt: true,
      cancelledAt: true,
      cancelReason: true,
    },
  });

  if (!emergency) {
    throw ApiError.notFound(
      "Emergency request not found",
      "EMERGENCY_NOT_FOUND"
    );
  }

  return emergency;
};

export const cancelEmergency = async (
  userId,
  emergencyId,
  reason
) => {
  const citizenId = await getCitizenId(userId);

  const existing = await prisma.emergency.findFirst({
    where: {
      id: emergencyId,
      citizenId,
    },
    select: {
      id: true,
      status: true,
    },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Emergency request not found",
      "EMERGENCY_NOT_FOUND"
    );
  }

  const cancellableStatuses = [
    "SUBMITTED",
    "UNDER_REVIEW",
  ];

  if (!cancellableStatuses.includes(existing.status)) {
    throw ApiError.badRequest(
      "This emergency cannot be cancelled because its response process has already progressed.",
      "EMERGENCY_CANNOT_BE_CANCELLED"
    );
  }

  const result = await prisma.emergency.updateMany({
    where: {
      id: emergencyId,
      citizenId,
      status: {
        in: cancellableStatuses,
      },
    },

    data: {
      status: "CANCELLED",
      cancelledAt: new Date(),
      cancelReason: reason?.trim() || "Cancelled by citizen",
    },
  });

  if (result.count === 0) {
    throw ApiError.conflict(
      "The emergency status changed. Refresh and try again.",
      "EMERGENCY_STATUS_CHANGED"
    );
  }

  return getEmergencyById(userId, emergencyId);
};
