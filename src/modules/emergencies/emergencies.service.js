
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";
import crypto from "crypto";
import fs from "fs/promises";

const emergencySelect = {
  id: true,
  referenceNumber: true,
  citizenId: true,
  reportingType: true,
  type: true,
  status: true,
  description: true,
  affectedCount: true,
  patientName: true,
  patientAge: true,
  patientNotes: true,

  submissionSource: true,
  offlineCallStatus: true,
  dispatchEligible: true,
  occurredAt: true,
  receivedAt: true,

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

// Supports JSON Boolean values and multipart string values.
const parseBoolean = (value) =>
  value === true ||
  value === "true" ||
  value === 1 ||
  value === "1";

const removeUploadedFiles = async (files = []) => {
  await Promise.all(
    files.map(async (file) => {
      if (!file?.path) return;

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

const getExistingEmergency = async (citizenId, idempotencyKey) => {
  if (!idempotencyKey) return null;

  return prisma.emergency.findUnique({
    where: {
      citizenId_idempotencyKey: {
        citizenId,
        idempotencyKey,
      },
    },
    select: emergencySelect,
  });
};

const validateReportingType = (reportingType) => {
  const value = reportingType || "SELF";

  if (!["SELF", "SOMEONE_ELSE"].includes(value)) {
    throw ApiError.badRequest(
      "Reporting type must be SELF or SOMEONE_ELSE",
      "INVALID_REPORTING_TYPE"
    );
  }

  return value;
};

const validateCoordinates = (input) => {
  const latitude = Number(input.latitude);
  const longitude = Number(input.longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180 ||
    (latitude === 0 && longitude === 0)
  ) {
    throw ApiError.badRequest(
      "A valid GPS latitude and longitude are required.",
      "INVALID_LOCATION"
    );
  }

  const accuracy =
    input.accuracy == null ? null : Number(input.accuracy);

  if (
    accuracy !== null &&
    (!Number.isFinite(accuracy) || accuracy < 0)
  ) {
    throw ApiError.badRequest(
      "GPS accuracy must be a valid non-negative number.",
      "INVALID_LOCATION_ACCURACY"
    );
  }

  return {
    latitude,
    longitude,
    accuracy,
  };
};

const validateOfflineSyncInput = (input) => {
  const validUUID =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  if (
    typeof input.idempotencyKey !== "string" ||
    !validUUID.test(input.idempotencyKey)
  ) {
    throw ApiError.badRequest(
      "A valid UUID idempotency key is required for offline synchronization",
      "INVALID_IDEMPOTENCY_KEY"
    );
  }

  if (
    !input.occurredAt ||
    Number.isNaN(new Date(input.occurredAt).getTime())
  ) {
    throw ApiError.badRequest(
      "A valid original emergency date and time is required",
      "INVALID_OCCURRED_AT"
    );
  }

  if (
    !["REPORTED", "NOT_REPORTED", "UNKNOWN"].includes(
      input.offlineCallStatus
    )
  ) {
    throw ApiError.badRequest(
      "Offline call status must be REPORTED, NOT_REPORTED, or UNKNOWN",
      "INVALID_OFFLINE_CALL_STATUS"
    );
  }
};

const getPatientMedicalSnapshot = async (citizenId) => {
  const medicalProfile = await prisma.medicalProfile.findUnique({
    where: { citizenId },
    select: {
      bloodGroup: true,
      conditions: true,
      allergies: true,
      medications: true,
      medicalNotes: true,
    },
  });

  if (!medicalProfile) return null;

  return {
    bloodGroup: medicalProfile.bloodGroup,
    conditions: medicalProfile.conditions,
    allergies: medicalProfile.allergies,
    medications: medicalProfile.medications,
    medicalNotes: medicalProfile.medicalNotes,
    capturedAt: new Date().toISOString(),
  };
};

const createEmergencyRecord = async ({
  userId,
  input,
  files = [],
  submissionSource,
}) => {
  try {
    const citizenId = await getCitizenId(userId);

    const reportingType = validateReportingType(input.reportingType);
    const isOfflineSync = submissionSource === "OFFLINE_SYNC";

    if (isOfflineSync) {
      validateOfflineSyncInput(input);
    }

    const coordinates = validateCoordinates(input);

    if (input.idempotencyKey) {
      const existing = await getExistingEmergency(
        citizenId,
        input.idempotencyKey
      );

      if (existing) {
        await removeUploadedFiles(files);
        return existing;
      }
    }

    const occurredAt = isOfflineSync
      ? new Date(input.occurredAt)
      : new Date();

    const receivedAt = new Date();

    const offlineCallStatus = isOfflineSync
      ? input.offlineCallStatus
      : "NOT_APPLICABLE";

    const dispatchEligible = isOfflineSync
      ? offlineCallStatus === "NOT_REPORTED"
      : true;

    // FIX: Accepts true from JSON and "true" from multipart requests.
    const medicalInfoConsent =
      reportingType === "SELF" &&
      parseBoolean(input.medicalInfoConsent);

    // Fetch the citizen's saved medical information only after consent.
    const patientMedicalSnapshot = medicalInfoConsent
      ? await getPatientMedicalSnapshot(citizenId)
      : null;

    // Diagnostic logging: never logs actual medical information.
    console.log("SOS medical consent check:", {
      citizenId,
      reportingType,
      consentReceived: parseBoolean(input.medicalInfoConsent),
      consentAccepted: medicalInfoConsent,
      medicalProfileFound: Boolean(patientMedicalSnapshot),
    });

    const isSomeoneElse = reportingType === "SOMEONE_ELSE";

    const imageRecords = files
      .filter((file) => file?.filename)
      .map((file) => ({
        url: `/uploads/${file.filename}`,
      }));

    const assessment =
      input.assessment &&
      typeof input.assessment === "object" &&
      !Array.isArray(input.assessment)
        ? input.assessment
        : {};

    const hasAssessment = Object.keys(assessment).length > 0;

    const emergency = await prisma.emergency.create({
      data: {
        referenceNumber: createReferenceNumber(),
        citizenId,
        reportingType,
        type: input.type,

        description: input.description || null,
        affectedCount: input.affectedCount ?? 1,

        patientName: isSomeoneElse
          ? input.patientName || null
          : null,

        patientAge: isSomeoneElse
          ? input.patientAge ?? null
          : null,

        patientNotes: isSomeoneElse
          ? input.patientNotes || null
          : null,

        idempotencyKey: input.idempotencyKey || null,

        submissionSource,
        offlineCallStatus,
        dispatchEligible,
        occurredAt,
        receivedAt,

        medicalInfoConsent,
        medicalInfoConsentAt: medicalInfoConsent
          ? receivedAt
          : null,

        patientMedicalSnapshot,

        locations: {
          create: {
            latitude: coordinates.latitude,
            longitude: coordinates.longitude,
            accuracy: coordinates.accuracy,
            address: input.address || null,
            recordedAt: occurredAt,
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

    const notificationContent = isOfflineSync
      ? offlineCallStatus === "REPORTED"
        ? {
            title: "Offline Emergency Record Received",
            body:
              "Your offline emergency record reached the server. " +
              "You indicated that you already reported it by calling 1122. " +
              "No duplicate dispatch request was created.",
          }
        : offlineCallStatus === "NOT_REPORTED"
          ? {
              title: "Offline Emergency Record Received",
              body:
                "Your offline emergency record reached the server and was " +
                "marked for control-room review. This does not mean an " +
                "ambulance has been assigned.",
            }
          : {
              title: "Offline Emergency Record Received",
              body:
                "Your offline emergency record reached the server. " +
                "The outcome of the 1122 call is unknown and requires " +
                "verification before dispatch.",
            }
      : {
          title: "SOS Request Received",
          body:
            `Your RESCUE-IQ SOS request ${emergency.referenceNumber} ` +
            "was received by the server. This confirms receipt only; " +
            "an ambulance has not yet been assigned.",
        };

    try {
      await prisma.notification.create({
        data: {
          userId,
          emergencyId: emergency.id,
          type: "EMERGENCY_CONFIRMED",
          title: notificationContent.title,
          body: notificationContent.body,
        },
      });
    } catch (notificationError) {
      console.error(
        "SOS saved, but notification creation failed:",
        notificationError
      );
    }

    return emergency;
  } catch (error) {
    if (error.code === "P2002" && input.idempotencyKey) {
      try {
        const citizen = await prisma.citizen.findUnique({
          where: { userId },
          select: { id: true },
        });

        if (citizen) {
          const existing = await getExistingEmergency(
            citizen.id,
            input.idempotencyKey
          );

          if (existing) {
            await removeUploadedFiles(files);
            return existing;
          }
        }
      } catch (lookupError) {
        console.error(
          "Could not retrieve duplicate emergency:",
          lookupError
        );
      }
    }

    await removeUploadedFiles(files);
    throw error;
  }
};

export const createEmergency = async (userId, input, files = []) => {
  return createEmergencyRecord({
    userId,
    input,
    files,
    submissionSource: "ONLINE",
  });
};

export const syncOfflineEmergency = async (
  userId,
  input,
  files = []
) => {
  return createEmergencyRecord({
    userId,
    input,
    files,
    submissionSource: "OFFLINE_SYNC",
  });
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
      orderBy: { occurredAt: "desc" },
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
      reportingType: true,
      status: true,

      submissionSource: true,
      offlineCallStatus: true,
      dispatchEligible: true,
      occurredAt: true,
      receivedAt: true,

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
