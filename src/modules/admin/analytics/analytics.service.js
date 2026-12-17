
import prisma from "../../../config/prisma.js";

const OPEN_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "AMBULANCE_ASSIGNED",
  "AMBULANCE_ON_THE_WAY",
  "AMBULANCE_ARRIVED",
];

const MONTH_COUNT = 6;

// Convert date into YYYY-MM format.
const getMonthKey = (date) => {
  return `${date.getUTCFullYear()}-${String(
    date.getUTCMonth() + 1
  ).padStart(2, "0")}`;
};

// Create the last six calendar months.
const createMonthlyBuckets = (now) => {
  const buckets = new Map();

  for (let i = MONTH_COUNT - 1; i >= 0; i--) {
    const date = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - i,
        1
      )
    );

    buckets.set(getMonthKey(date), 0);
  }

  const start = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() - (MONTH_COUNT - 1),
      1
    )
  );

  const end = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth() + 1,
      1
    )
  );

  return { buckets, start, end };
};

// Convert Prisma groupBy results into key-value objects.
const groupCounts = (groups, field) => {
  return Object.fromEntries(
    groups.map((item) => [
      item[field],
      item._count._all,
    ])
  );
};

// Calculate monthly counts using the same six-month period.
const buildMonthlyCounts = (records, field, now) => {
  const { buckets } = createMonthlyBuckets(now);

  for (const record of records) {
    const date = record[field];

    if (!date) continue;

    const month = getMonthKey(date);

    if (buckets.has(month)) {
      buckets.set(
        month,
        buckets.get(month) + 1
      );
    }
  }

  return Array.from(
    buckets,
    ([month, total]) => ({
      month,
      total,
    })
  );
};

// Main analytics service.
export const getAnalyticsOverview = async () => {
  const now = new Date();

  const { start, end } = createMonthlyBuckets(now);

  const [
    totalEmergencies,
    totalCitizens,
    totalUsers,
    activeUsers,

    statusGroups,
    typeGroups,
    reportingTypeGroups,
    submissionSourceGroups,
    offlineCallStatusGroups,
    dispatchGroups,

    monthlyIncidentRecords,
    monthlyReceivedRecords,

    dispatchEligibleEmergencies,
    nonDispatchEligibleEmergencies,

    consentedSelfEmergencies,
    nonConsentedSelfEmergencies,
    someoneElseEmergencies,
    invalidSomeoneElseConsent,
  ] = await Promise.all([
    // Overall statistics.
    prisma.emergency.count(),

    prisma.citizen.count(),

    prisma.user.count(),

    prisma.user.count({
      where: {
        isActive: true,
      },
    }),

    // Emergency status breakdown.
    prisma.emergency.groupBy({
      by: ["status"],
      _count: {
        _all: true,
      },
    }),

    // Emergency type breakdown.
    prisma.emergency.groupBy({
      by: ["type"],
      _count: {
        _all: true,
      },
    }),

    // SELF and SOMEONE_ELSE reports.
    prisma.emergency.groupBy({
      by: ["reportingType"],
      _count: {
        _all: true,
      },
    }),

    // ONLINE and OFFLINE_SYNC reports.
    prisma.emergency.groupBy({
      by: ["submissionSource"],
      _count: {
        _all: true,
      },
    }),

    // Offline call status breakdown.
    prisma.emergency.groupBy({
      by: ["offlineCallStatus"],
      _count: {
        _all: true,
      },
    }),

    // Dispatch eligibility breakdown.
    prisma.emergency.groupBy({
      by: ["dispatchEligible"],
      _count: {
        _all: true,
      },
    }),

    // Monthly emergencies based on original occurrence date.
    prisma.emergency.findMany({
      where: {
        occurredAt: {
          gte: start,
          lt: end,
        },
      },
      select: {
        occurredAt: true,
      },
    }),

    // Monthly reports based on backend receipt date.
    prisma.emergency.findMany({
      where: {
        receivedAt: {
          gte: start,
          lt: end,
        },
      },
      select: {
        receivedAt: true,
      },
    }),

    // Dispatch-eligible emergencies.
    prisma.emergency.count({
      where: {
        dispatchEligible: true,
      },
    }),

    // Emergencies not eligible for dispatch.
    prisma.emergency.count({
      where: {
        dispatchEligible: false,
      },
    }),

    // SELF reports with medical consent.
    prisma.emergency.count({
      where: {
        reportingType: "SELF",
        medicalInfoConsent: true,
      },
    }),

    // SELF reports without medical consent.
    prisma.emergency.count({
      where: {
        reportingType: "SELF",
        medicalInfoConsent: false,
      },
    }),

    // Reports made for someone else.
    prisma.emergency.count({
      where: {
        reportingType: "SOMEONE_ELSE",
      },
    }),

    // Detect inconsistent consent flags.
    prisma.emergency.count({
      where: {
        reportingType: "SOMEONE_ELSE",
        medicalInfoConsent: true,
      },
    }),
  ]);

  // Prepare breakdown objects.
  const statusBreakdown = groupCounts(
    statusGroups,
    "status"
  );

  const typeBreakdown = groupCounts(
    typeGroups,
    "type"
  );

  const reportingTypeBreakdown = groupCounts(
    reportingTypeGroups,
    "reportingType"
  );

  const submissionSourceBreakdown = groupCounts(
    submissionSourceGroups,
    "submissionSource"
  );

  const offlineCallStatusBreakdown = groupCounts(
    offlineCallStatusGroups,
    "offlineCallStatus"
  );

  const dispatchEligibilityBreakdown = groupCounts(
    dispatchGroups,
    "dispatchEligible"
  );

  // Calculate open emergencies.
  const openEmergencies = OPEN_STATUSES.reduce(
    (total, status) => {
      return total + (statusBreakdown[status] || 0);
    },
    0
  );

  const completedEmergencies =
    statusBreakdown.COMPLETED || 0;

  const cancelledEmergencies =
    statusBreakdown.CANCELLED || 0;

  // Return complete analytics data.
  return {
    generatedAt: now.toISOString(),

    period: {
      months: MONTH_COUNT,
      startDate: start.toISOString(),
      endDate: end.toISOString(),
    },

    // Main dashboard statistics.
    overview: {
      totalEmergencies,
      openEmergencies,
      completedEmergencies,
      cancelledEmergencies,
      totalCitizens,
      totalUsers,
      activeUsers,
    },

    // Emergency breakdowns.
    emergencyStatusBreakdown: statusBreakdown,

    emergencyTypeBreakdown: typeBreakdown,

    reportingTypeBreakdown,

    submissionSourceBreakdown,

    offlineCallStatusBreakdown,

    dispatchEligibilityBreakdown,

    // Dispatch statistics.
    dispatch: {
      eligible: dispatchEligibleEmergencies,
      notEligible: nonDispatchEligibleEmergencies,
    },

    // Aggregate medical consent statistics only.
    // No medical profile information is returned.
    medicalConsent: {
      consentedSelf: consentedSelfEmergencies,
      notConsentedSelf: nonConsentedSelfEmergencies,
      someoneElse: someoneElseEmergencies,
      invalidSomeoneElseConsent,
    },

    // Monthly emergency trends based on occurredAt.
    monthlyEmergencies: buildMonthlyCounts(
      monthlyIncidentRecords,
      "occurredAt",
      now
    ),

    // Monthly report trends based on receivedAt.
    monthlyReceivedReports: buildMonthlyCounts(
      monthlyReceivedRecords,
      "receivedAt",
      now
    ),
  };
};
