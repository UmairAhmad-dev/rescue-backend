
import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";
import {
  EMERGENCY_STATUSES,
  EMERGENCY_TYPES,
  STATUS_TRANSITIONS,
  STATUS_NOTIFICATION,
  parsePagination,
  getLatestLocation,
  emergencyListInclude,
} from "../shared/admin.helpers.js";

// ------------------------------------------------------
// REVERSE GEOCODING
// ------------------------------------------------------

const addressCache = new Map();

const getAddressFromCoordinates = async (latitude, longitude) => {
  const lat = Number(latitude);
  const lon = Number(longitude);

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }

  const cacheKey = `${lat.toFixed(5)},${lon.toFixed(5)}`;

  if (addressCache.has(cacheKey)) {
    return addressCache.get(cacheKey);
  }

  const apiKey = process.env.GEOAPIFY_API_KEY;

  if (!apiKey) {
    console.warn("GEOAPIFY_API_KEY is missing.");
    return null;
  }

  try {
    const params = new URLSearchParams({
      lat: String(lat),
      lon: String(lon),
      format: "json",
      lang: "en",
      apiKey,
    });

    const response = await fetch(
      `https://api.geoapify.com/v1/geocode/reverse?${params}`,
      { signal: AbortSignal.timeout(7000) }
    );

    if (!response.ok) {
      console.error("Reverse geocoding failed:", response.status);
      return null;
    }

    const data = await response.json();
    const address = data?.results?.[0]?.formatted || null;

    if (address) {
      addressCache.set(cacheKey, address);

      if (addressCache.size > 500) {
        const firstKey = addressCache.keys().next().value;
        if (firstKey) addressCache.delete(firstKey);
      }
    }

    return address;
  } catch (error) {
    console.error("Reverse geocoding error:", error.message);
    return null;
  }
};

// ------------------------------------------------------
// LOCATION ENRICHMENT
// ------------------------------------------------------

const enrichLocation = async (location) => {
  if (!location) {
    return {
      latitude: null,
      longitude: null,
      accuracy: null,
      address: null,
      locationConfirmed: false,
      locationStatus: "NOT_PROVIDED",
      mapUrl: null,
    };
  }

  const latitude = Number(location.latitude);
  const longitude = Number(location.longitude);

  const validCoordinates =
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    longitude >= -180 &&
    longitude <= 180 &&
    !(latitude === 0 && longitude === 0);

  if (!validCoordinates) {
    return {
      ...location,
      latitude: null,
      longitude: null,
      locationConfirmed: false,
      locationStatus: "NOT_CONFIRMED",
      mapUrl: null,
    };
  }

  const accuracy =
    location.accuracy == null ? null : Number(location.accuracy);

  const validAccuracy =
    accuracy !== null &&
    Number.isFinite(accuracy) &&
    accuracy >= 0;

  let address = location.address?.trim() || null;

  if (!address) {
    address = await getAddressFromCoordinates(latitude, longitude);
  }

  let locationStatus = "GPS_ACCURACY_UNKNOWN";

  if (validAccuracy) {
    if (accuracy <= 20) {
      locationStatus = "GPS_HIGH_ACCURACY";
    } else if (accuracy <= 50) {
      locationStatus = "GPS_ACCEPTABLE";
    } else {
      locationStatus = "GPS_LOW_ACCURACY";
    }
  }

  return {
    ...location,
    latitude,
    longitude,
    accuracy: validAccuracy ? accuracy : null,
    address,
    locationConfirmed: true,
    locationStatus,
    mapUrl: `https://www.google.com/maps?q=${latitude},${longitude}`,
  };
};

// ------------------------------------------------------
// PATIENT INFORMATION
// ------------------------------------------------------

const getPatientInformation = (emergency) => {
  if (emergency.reportingType === "SOMEONE_ELSE") {
    return {
      reportingType: "SOMEONE_ELSE",
      patientType: "OTHER_PERSON",
      name: emergency.patientName || null,
      age: emergency.patientAge ?? null,
      notes: emergency.patientNotes || null,
      medicalInfoConsent: false,
      medicalInformationAvailable: false,
      medicalSnapshot: null,
    };
  }

  const consentGiven = emergency.medicalInfoConsent === true;

  const snapshot =
    consentGiven && emergency.patientMedicalSnapshot
      ? emergency.patientMedicalSnapshot
      : null;

  return {
    reportingType: "SELF",
    patientType: "CITIZEN",
    name: emergency.citizen?.fullName || null,
    age: null,
    notes: null,
    medicalInfoConsent: consentGiven,
    medicalInformationAvailable: Boolean(snapshot),
    medicalSnapshot: snapshot,
  };
};

// ------------------------------------------------------
// GET ALL EMERGENCIES
// ------------------------------------------------------

export const getAllEmergencies = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (query.status) {
    if (!EMERGENCY_STATUSES.includes(query.status)) {
      throw ApiError.badRequest(
        "Invalid emergency status",
        "INVALID_STATUS"
      );
    }

    where.status = query.status;
  }

  if (query.type) {
    if (!EMERGENCY_TYPES.includes(query.type)) {
      throw ApiError.badRequest(
        "Invalid emergency type",
        "INVALID_EMERGENCY_TYPE"
      );
    }

    where.type = query.type;
  }

  if (
    query.reportingType &&
    ["SELF", "SOMEONE_ELSE"].includes(query.reportingType)
  ) {
    where.reportingType = query.reportingType;
  }

  if (query.search && String(query.search).trim()) {
    const search = String(query.search).trim();

    where.OR = [
      {
        referenceNumber: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        description: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        patientName: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        citizen: {
          is: {
            fullName: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      },
    ];
  }

  const [total, emergencies] = await Promise.all([
    prisma.emergency.count({ where }),

    prisma.emergency.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: emergencyListInclude,
    }),
  ]);

  const formattedEmergencies = await Promise.all(
    emergencies.map(async (emergency) => {
      const latestLocation = getLatestLocation(emergency.locations);
      const location = await enrichLocation(latestLocation);

      return {
        id: emergency.id,
        referenceNumber: emergency.referenceNumber,

        reportingType: emergency.reportingType || "SELF",

        type: emergency.type,
        status: emergency.status,
        description: emergency.description,
        affectedCount: emergency.affectedCount,

        submissionSource: emergency.submissionSource,
        offlineCallStatus: emergency.offlineCallStatus,
        dispatchEligible: emergency.dispatchEligible,
        occurredAt: emergency.occurredAt,
        receivedAt: emergency.receivedAt,

        medicalInfoConsent: emergency.medicalInfoConsent,

        patient: {
          reportingType: emergency.reportingType || "SELF",

          name:
            emergency.reportingType === "SOMEONE_ELSE"
              ? emergency.patientName || null
              : emergency.citizen.fullName,

          age:
            emergency.reportingType === "SOMEONE_ELSE"
              ? emergency.patientAge ?? null
              : null,

          notes:
            emergency.reportingType === "SOMEONE_ELSE"
              ? emergency.patientNotes || null
              : null,
        },

        createdAt: emergency.createdAt,
        updatedAt: emergency.updatedAt,

        citizen: {
          id: emergency.citizen.id,
          fullName: emergency.citizen.fullName,
          phone: emergency.citizen.user?.phone || null,
          email: emergency.citizen.user?.email || null,
          address: emergency.citizen.address,
        },

        location,
        images: emergency.images || [],
        assessment: emergency.assessment || null,
      };
    })
  );

  return {
    emergencies: formattedEmergencies,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ------------------------------------------------------
// GET EMERGENCY DETAILS
// ------------------------------------------------------

export const getEmergencyDetails = async (emergencyId) => {
  const emergency = await prisma.emergency.findUnique({
    where: { id: emergencyId },

    include: {
      citizen: {
        include: {
          user: {
            select: {
              id: true,
              email: true,
              phone: true,
              isActive: true,
              createdAt: true,
            },
          },
          emergencyContacts: true,
        },
      },

      locations: {
        orderBy: { recordedAt: "desc" },
      },

      images: {
        orderBy: { createdAt: "desc" },
      },

      assessment: true,
    },
  });

  if (!emergency) {
    throw ApiError.notFound(
      "Emergency record not found",
      "EMERGENCY_NOT_FOUND"
    );
  }

  const locations = await Promise.all(
    emergency.locations.map(enrichLocation)
  );

  const patientInformation = getPatientInformation(emergency);

  return {
    id: emergency.id,
    referenceNumber: emergency.referenceNumber,

    reportingType: emergency.reportingType || "SELF",

    reportingTypeLabel:
      emergency.reportingType === "SOMEONE_ELSE"
        ? "SOS for Someone Else"
        : "SOS for Myself",

    type: emergency.type,
    status: emergency.status,
    description: emergency.description,
    affectedCount: emergency.affectedCount,

    submissionSource: emergency.submissionSource,
    offlineCallStatus: emergency.offlineCallStatus,
    dispatchEligible: emergency.dispatchEligible,
    occurredAt: emergency.occurredAt,
    receivedAt: emergency.receivedAt,

    medicalInfoConsent: emergency.medicalInfoConsent === true,
    medicalInfoConsentAt: emergency.medicalInfoConsentAt || null,

    medicalInformationAvailable:
      patientInformation.medicalInformationAvailable,

    patient: patientInformation,

    createdAt: emergency.createdAt,
    updatedAt: emergency.updatedAt,
    cancelledAt: emergency.cancelledAt,
    cancelReason: emergency.cancelReason,

    citizen: {
      id: emergency.citizen.id,
      fullName: emergency.citizen.fullName,
      address: emergency.citizen.address,
      emergencyContactNumber:
        emergency.citizen.emergencyContactNumber,
      profileImageUrl: emergency.citizen.profileImageUrl,
      user: emergency.citizen.user,
      emergencyContacts: emergency.citizen.emergencyContacts,
    },

    locations,
    location: locations[0] || null,

    images: emergency.images,

    assessment: emergency.assessment || null,

    patientMedicalSnapshot:
      emergency.reportingType === "SELF" &&
      emergency.medicalInfoConsent === true
        ? emergency.patientMedicalSnapshot || null
        : null,
  };
};

// ------------------------------------------------------
// UPDATE EMERGENCY STATUS
// ------------------------------------------------------

export const updateEmergencyStatus = async (
  emergencyId,
  newStatus,
  adminId
) => {
  if (!EMERGENCY_STATUSES.includes(newStatus)) {
    throw ApiError.badRequest(
      "Invalid emergency status",
      "INVALID_STATUS"
    );
  }

  const emergency = await prisma.emergency.findUnique({
    where: { id: emergencyId },

    include: {
      citizen: {
        select: {
          userId: true,
        },
      },
    },
  });

  if (!emergency) {
    throw ApiError.notFound(
      "Emergency record not found",
      "EMERGENCY_NOT_FOUND"
    );
  }

  const allowedTransitions = STATUS_TRANSITIONS[emergency.status];

  if (!allowedTransitions?.includes(newStatus)) {
    throw ApiError.badRequest(
      `Cannot change emergency status from ${emergency.status} to ${newStatus}`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  const notification = STATUS_NOTIFICATION[newStatus];

  const updatedEmergency = await prisma.$transaction(async (tx) => {
    const updated = await tx.emergency.update({
      where: { id: emergencyId },

      data: {
        status: newStatus,

        ...(newStatus === "CANCELLED"
          ? { cancelledAt: new Date() }
          : {}),
      },
    });

    if (notification) {
      await tx.notification.create({
        data: {
          userId: emergency.citizen.userId,
          emergencyId: emergency.id,
          type: notification.type,
          title: notification.title,
          body: notification.body,
        },
      });
    }

    return updated;
  });

  return {
    emergency: updatedEmergency,
    message: "Emergency status updated and citizen notified",
    updatedBy: adminId,
  };
};
