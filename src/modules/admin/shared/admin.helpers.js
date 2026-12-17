export const EMERGENCY_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "AMBULANCE_ASSIGNED",
  "AMBULANCE_ON_THE_WAY",
  "AMBULANCE_ARRIVED",
  "COMPLETED",
  "CANCELLED",
];

export const EMERGENCY_TYPES = [
  "MEDICAL",
  "ROAD_ACCIDENT",
  "FIRE",
  "RESCUE",
  "OTHER",
];

export const STATUS_TRANSITIONS = {
  SUBMITTED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["AMBULANCE_ASSIGNED", "CANCELLED"],
  AMBULANCE_ASSIGNED: ["AMBULANCE_ON_THE_WAY", "CANCELLED"],
  AMBULANCE_ON_THE_WAY: ["AMBULANCE_ARRIVED", "CANCELLED"],
  AMBULANCE_ARRIVED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export const STATUS_NOTIFICATION = {
  UNDER_REVIEW: {
    type: "STATUS_UPDATE",
    title: "Emergency Under Review",
    body: "Your emergency request is being reviewed by the control room.",
  },
  AMBULANCE_ASSIGNED: {
    type: "AMBULANCE_ASSIGNED",
    title: "Ambulance Assigned",
    body: "An ambulance has been assigned to your emergency.",
  },
  AMBULANCE_ON_THE_WAY: {
    type: "AMBULANCE_DEPARTED",
    title: "Ambulance On The Way",
    body: "Your assigned ambulance is on its way.",
  },
  AMBULANCE_ARRIVED: {
    type: "AMBULANCE_ARRIVED",
    title: "Ambulance Arrived",
    body: "The ambulance has arrived at the emergency location.",
  },
  COMPLETED: {
    type: "STATUS_UPDATE",
    title: "Emergency Completed",
    body: "Your emergency request has been marked as completed.",
  },
  CANCELLED: {
    type: "STATUS_UPDATE",
    title: "Emergency Cancelled",
    body: "Your emergency request has been cancelled.",
  },
};

export const parsePagination = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10));

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

export const getLatestLocation = (locations) => {
  if (!locations || locations.length === 0) return null;
  return locations[0];
};

export const emergencyListInclude = {
  citizen: {
    include: {
      user: {
        select: {
          id: true,
          email: true,
          phone: true,
          isActive: true,
        },
      },
    },
  },
  locations: {
    orderBy: { recordedAt: "desc" },
    take: 1,
  },
  images: true,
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
