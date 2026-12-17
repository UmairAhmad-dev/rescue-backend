
import prisma from "../../../config/prisma.js";
import {
  emergencyListInclude,
  getLatestLocation,
  EMERGENCY_STATUSES,
} from "../shared/admin.helpers.js";

const OPEN_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "AMBULANCE_ASSIGNED",
  "AMBULANCE_ON_THE_WAY",
  "AMBULANCE_ARRIVED",
];

const AMBULANCE_STATUSES = [
  "AVAILABLE",
  "ASSIGNED",
  "ON_DUTY",
  "OUT_OF_SERVICE",
];

export const getDashboardStats = async () => {
  const [
    totalEmergencies,
    totalCitizens,
    totalUsers,
    activeUsers,
    totalArticles,
    publishedArticles,
    emergencyGroups,
    recentEmergencies,

    // Ambulance fleet statistics
    totalAmbulances,
    activeAmbulances,
    availableAmbulances,
    assignedAmbulances,
    onDutyAmbulances,
    outOfServiceAmbulances,
    activeAssignments,
    ambulanceGroups,
  ] = await Promise.all([
    prisma.emergency.count(),

    prisma.citizen.count(),

    prisma.user.count(),

    prisma.user.count({
      where: { isActive: true },
    }),

    prisma.awarenessArticle.count(),

    prisma.awarenessArticle.count({
      where: {
        isApproved: true,
        isPublished: true,
      },
    }),

    prisma.emergency.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),

    prisma.emergency.findMany({
      take: 8,
      orderBy: { createdAt: "desc" },
      include: emergencyListInclude,
    }),

    prisma.ambulance.count(),

    prisma.ambulance.count({
      where: { isActive: true },
    }),

    prisma.ambulance.count({
      where: {
        isActive: true,
        status: "AVAILABLE",
      },
    }),

    prisma.ambulance.count({
      where: {
        isActive: true,
        status: "ASSIGNED",
      },
    }),

    prisma.ambulance.count({
      where: {
        isActive: true,
        status: "ON_DUTY",
      },
    }),

    prisma.ambulance.count({
      where: {
        status: "OUT_OF_SERVICE",
      },
    }),

    prisma.ambulanceAssignment.count({
      where: { status: "ACTIVE" },
    }),

    prisma.ambulance.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  // Emergency status counts
  const statusCounts = Object.fromEntries(
    EMERGENCY_STATUSES.map((status) => [status, 0])
  );

  for (const group of emergencyGroups) {
    statusCounts[group.status] = group._count._all;
  }

  const openEmergencies = OPEN_STATUSES.reduce(
    (total, status) => total + (statusCounts[status] || 0),
    0
  );

  // Ambulance status counts
  const ambulanceStatusCounts = Object.fromEntries(
    AMBULANCE_STATUSES.map((status) => [status, 0])
  );

  for (const group of ambulanceGroups) {
    ambulanceStatusCounts[group.status] = group._count._all;
  }

  return {
    overview: {
      totalEmergencies,
      openEmergencies,
      completedEmergencies: statusCounts.COMPLETED || 0,
      cancelledEmergencies: statusCounts.CANCELLED || 0,

      totalCitizens,
      totalUsers,
      activeUsers,

      totalArticles,
      publishedArticles,

      totalAmbulances,
      activeAmbulances,
      availableAmbulances,
      assignedAmbulances,
      onDutyAmbulances,
      outOfServiceAmbulances,
      activeAssignments,
    },

    emergencyStatusBreakdown: statusCounts,

    ambulanceStatusBreakdown: ambulanceStatusCounts,

    recentEmergencies: recentEmergencies.map((emergency) => ({
      id: emergency.id,
      referenceNumber: emergency.referenceNumber,
      type: emergency.type,
      status: emergency.status,
      description: emergency.description,
      affectedCount: emergency.affectedCount,

      createdAt: emergency.createdAt,
      updatedAt: emergency.updatedAt,

      // Offline SOS synchronization information
      submissionSource: emergency.submissionSource,
      offlineCallStatus: emergency.offlineCallStatus,
      dispatchEligible: emergency.dispatchEligible,
      occurredAt: emergency.occurredAt,
      receivedAt: emergency.receivedAt,

      // Citizen who submitted the SOS
      citizen: {
        id: emergency.citizen.id,
        fullName: emergency.citizen.fullName,
        phone: emergency.citizen.user.phone,
        email: emergency.citizen.user.email,
      },

      // Latest GPS location received with the emergency
      location: getLatestLocation(emergency.locations),
    })),
  };
};
