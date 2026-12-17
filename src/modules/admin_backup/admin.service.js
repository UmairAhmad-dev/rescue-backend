
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

// ======================================================
// CONSTANTS
// ======================================================

const EMERGENCY_STATUSES = [
  "SUBMITTED",
  "UNDER_REVIEW",
  "AMBULANCE_ASSIGNED",
  "AMBULANCE_ON_THE_WAY",
  "AMBULANCE_ARRIVED",
  "COMPLETED",
  "CANCELLED",
];

const EMERGENCY_TYPES = [
  "MEDICAL",
  "ROAD_ACCIDENT",
  "FIRE",
  "RESCUE",
  "OTHER",
];

const STATUS_TRANSITIONS = {
  SUBMITTED: ["UNDER_REVIEW", "CANCELLED"],
  UNDER_REVIEW: ["AMBULANCE_ASSIGNED", "CANCELLED"],
  AMBULANCE_ASSIGNED: ["AMBULANCE_ON_THE_WAY", "CANCELLED"],
  AMBULANCE_ON_THE_WAY: ["AMBULANCE_ARRIVED", "CANCELLED"],
  AMBULANCE_ARRIVED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

const STATUS_NOTIFICATION = {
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

// ======================================================
// HELPERS
// ======================================================

const parsePagination = (query = {}) => {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(
    100,
    Math.max(1, Number.parseInt(query.limit, 10) || 10)
  );

  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const getLatestLocation = (locations) => {
  if (!locations || locations.length === 0) {
    return null;
  }

  return locations[0];
};

const emergencyListInclude = {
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
    orderBy: {
      recordedAt: "desc",
    },
    take: 1,
  },
  images: true,
};

// ======================================================
// 1. ADMIN DASHBOARD
// ======================================================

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
      _count: {
        _all: true,
      },
    }),

    prisma.emergency.findMany({
      take: 8,
      orderBy: {
        createdAt: "desc",
      },
      include: emergencyListInclude,
    }),
  ]);

  const statusCounts = Object.fromEntries(
    EMERGENCY_STATUSES.map((status) => [status, 0])
  );

  for (const group of emergencyGroups) {
    statusCounts[group.status] = group._count._all;
  }

  const openStatuses = [
    "SUBMITTED",
    "UNDER_REVIEW",
    "AMBULANCE_ASSIGNED",
    "AMBULANCE_ON_THE_WAY",
    "AMBULANCE_ARRIVED",
  ];

  const openEmergencies = openStatuses.reduce(
    (total, status) => total + statusCounts[status],
    0
  );

  return {
    overview: {
      totalEmergencies,
      openEmergencies,
      completedEmergencies: statusCounts.COMPLETED,
      cancelledEmergencies: statusCounts.CANCELLED,
      totalCitizens,
      totalUsers,
      activeUsers,
      totalArticles,
      publishedArticles,
    },

    emergencyStatusBreakdown: statusCounts,

    recentEmergencies: recentEmergencies.map((emergency) => ({
      id: emergency.id,
      referenceNumber: emergency.referenceNumber,
      type: emergency.type,
      status: emergency.status,
      description: emergency.description,
      affectedCount: emergency.affectedCount,
      createdAt: emergency.createdAt,
      citizen: {
        id: emergency.citizen.id,
        fullName: emergency.citizen.fullName,
        phone: emergency.citizen.user.phone,
        email: emergency.citizen.user.email,
      },
      location: getLatestLocation(emergency.locations),
    })),
  };
};

// ======================================================
// 2. GET ALL EMERGENCIES
// ======================================================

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
      orderBy: {
        createdAt: "desc",
      },
      include: emergencyListInclude,
    }),
  ]);

  return {
    emergencies: emergencies.map((emergency) => ({
      id: emergency.id,
      referenceNumber: emergency.referenceNumber,
      type: emergency.type,
      status: emergency.status,
      description: emergency.description,
      affectedCount: emergency.affectedCount,
      createdAt: emergency.createdAt,
      updatedAt: emergency.updatedAt,

      citizen: {
        id: emergency.citizen.id,
        fullName: emergency.citizen.fullName,
        phone: emergency.citizen.user.phone,
        email: emergency.citizen.user.email,
        address: emergency.citizen.address,
      },

      location: getLatestLocation(emergency.locations),
      images: emergency.images,
    })),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ======================================================
// 3. GET EMERGENCY DETAILS
// ======================================================

export const getEmergencyDetails = async (emergencyId) => {
  const emergency = await prisma.emergency.findUnique({
    where: {
      id: emergencyId,
    },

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
        orderBy: {
          recordedAt: "desc",
        },
      },

      images: {
        orderBy: {
          createdAt: "desc",
        },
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

  const result = {
    id: emergency.id,
    referenceNumber: emergency.referenceNumber,
    type: emergency.type,
    status: emergency.status,
    description: emergency.description,
    affectedCount: emergency.affectedCount,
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

    locations: emergency.locations,
    images: emergency.images,

    medicalInformationAvailable: emergency.medicalInfoConsent,
  };

  // Only expose emergency medical information when consent exists.
  if (emergency.medicalInfoConsent) {
    result.patient = {
      name: emergency.patientName,
      age: emergency.patientAge,
      notes: emergency.patientNotes,
    };

    result.assessment = emergency.assessment;
  }

  return result;
};

// ======================================================
// 4. UPDATE EMERGENCY STATUS
// ======================================================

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
    where: {
      id: emergencyId,
    },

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

  if (!allowedTransitions.includes(newStatus)) {
    throw ApiError.badRequest(
      `Cannot change emergency status from ${emergency.status} to ${newStatus}`,
      "INVALID_STATUS_TRANSITION"
    );
  }

  const notification = STATUS_NOTIFICATION[newStatus];

  const updatedEmergency = await prisma.$transaction(async (tx) => {
    const updated = await tx.emergency.update({
      where: {
        id: emergencyId,
      },

      data: {
        status: newStatus,

        ...(newStatus === "CANCELLED"
          ? { cancelledAt: new Date() }
          : {}),
      },
    });

    await tx.notification.create({
      data: {
        userId: emergency.citizen.userId,
        emergencyId: emergency.id,
        type: notification.type,
        title: notification.title,
        body: notification.body,
      },
    });

    return updated;
  });

  return {
    emergency: updatedEmergency,
    message: "Emergency status updated and citizen notified",
    updatedBy: adminId,
  };
};



// ======================================================
// 5. GET ALL CITIZENS
// ======================================================

export const getAllCitizens = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (query.search && String(query.search).trim()) {
    const search = String(query.search).trim();

    where.OR = [
      {
        fullName: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        address: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        user: {
          is: {
            phone: {
              contains: search,
            },
          },
        },
      },
      {
        user: {
          is: {
            email: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      },
    ];
  }

  const [total, citizens] = await Promise.all([
    prisma.citizen.count({ where }),

    prisma.citizen.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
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
        _count: {
          select: {
            emergencies: true,
            emergencyContacts: true,
          },
        },
      },
    }),
  ]);

  return {
    citizens: citizens.map((citizen) => ({
      id: citizen.id,
      fullName: citizen.fullName,
      address: citizen.address,
      emergencyContactNumber: citizen.emergencyContactNumber,
      profileImageUrl: citizen.profileImageUrl,
      createdAt: citizen.createdAt,
      user: citizen.user,
      totalEmergencies: citizen._count.emergencies,
      totalEmergencyContacts: citizen._count.emergencyContacts,
    })),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ======================================================
// 6. GET CITIZEN DETAILS
// ======================================================

export const getCitizenDetails = async (citizenId) => {
  const citizen = await prisma.citizen.findUnique({
    where: {
      id: citizenId,
    },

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

      emergencies: {
        orderBy: {
          createdAt: "desc",
        },
        take: 20,
        select: {
          id: true,
          referenceNumber: true,
          type: true,
          status: true,
          description: true,
          affectedCount: true,
          createdAt: true,
        },
      },

      _count: {
        select: {
          emergencies: true,
        },
      },
    },
  });

  if (!citizen) {
    throw ApiError.notFound(
      "Citizen record not found",
      "CITIZEN_NOT_FOUND"
    );
  }

  return {
    id: citizen.id,
    fullName: citizen.fullName,
    address: citizen.address,
    emergencyContactNumber: citizen.emergencyContactNumber,
    profileImageUrl: citizen.profileImageUrl,
    createdAt: citizen.createdAt,

    user: citizen.user,
    emergencyContacts: citizen.emergencyContacts,

    totalEmergencies: citizen._count.emergencies,
    recentEmergencies: citizen.emergencies,
  };
};

// ======================================================
// 7. GET ALL AWARENESS ARTICLES (ADMIN)
// ======================================================

export const getAllAwarenessArticles = async (query = {}) => {
  const { page, limit, skip } = parsePagination(query);

  const where = {};

  if (query.category) {
    where.category = query.category;
  }

  if (query.search && String(query.search).trim()) {
    const search = String(query.search).trim();

    where.OR = [
      {
        title: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        summary: {
          contains: search,
          mode: "insensitive",
        },
      },
    ];
  }

  if (query.approval === "approved") {
    where.isApproved = true;
  } else if (query.approval === "pending") {
    where.isApproved = false;
  }

  if (query.publication === "published") {
    where.isPublished = true;
  } else if (query.publication === "unpublished") {
    where.isPublished = false;
  }

  const [total, articles] = await Promise.all([
    prisma.awarenessArticle.count({ where }),

    prisma.awarenessArticle.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
    }),
  ]);

  return {
    articles,

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ======================================================
// 8. CREATE AWARENESS ARTICLE
// ======================================================

export const createAwarenessArticle = async (data) => {
  const {
    title,
    summary,
    content,
    category,
    language,
    source,
  } = data;

  if (
    !title?.trim() ||
    !content?.trim() ||
    !category
  ) {
    throw ApiError.badRequest(
      "Title, content and category are required",
      "ARTICLE_FIELDS_REQUIRED"
    );
  }

  const categories = [
    "EMERGENCY_GUIDE",
    "FIRST_AID",
    "APP_GUIDE",
    "SAFETY_TIPS",
  ];

  if (!categories.includes(category)) {
    throw ApiError.badRequest(
      "Invalid awareness article category",
      "INVALID_ARTICLE_CATEGORY"
    );
  }

  return prisma.awarenessArticle.create({
    data: {
      title: title.trim(),
      summary: summary?.trim() || null,
      content: content.trim(),
      category,
      language: language?.trim() || "en",
      source: source?.trim() || null,

      // New articles require approval before publication.
      isApproved: false,
      isPublished: false,
    },
  });
};

// ======================================================
// 9. UPDATE AWARENESS ARTICLE
// ======================================================

export const updateAwarenessArticle = async (articleId, data) => {
  const existing = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!existing) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  const allowedFields = [
    "title",
    "summary",
    "content",
    "category",
    "language",
    "source",
  ];

  const updateData = {};

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      updateData[field] = data[field];
    }
  }

  if (
    updateData.title !== undefined &&
    (!updateData.title || !updateData.title.trim())
  ) {
    throw ApiError.badRequest(
      "Article title cannot be empty",
      "INVALID_ARTICLE_TITLE"
    );
  }

  if (
    updateData.content !== undefined &&
    (!updateData.content || !updateData.content.trim())
  ) {
    throw ApiError.badRequest(
      "Article content cannot be empty",
      "INVALID_ARTICLE_CONTENT"
    );
  }

  if (updateData.category !== undefined) {
    const categories = [
      "EMERGENCY_GUIDE",
      "FIRST_AID",
      "APP_GUIDE",
      "SAFETY_TIPS",
    ];

    if (!categories.includes(updateData.category)) {
      throw ApiError.badRequest(
        "Invalid awareness article category",
        "INVALID_ARTICLE_CATEGORY"
      );
    }
  }

  if (updateData.title !== undefined) {
    updateData.title = updateData.title.trim();
  }

  if (updateData.content !== undefined) {
    updateData.content = updateData.content.trim();
  }

  if (updateData.summary !== undefined) {
    updateData.summary = updateData.summary?.trim() || null;
  }

  if (updateData.language !== undefined) {
    updateData.language = updateData.language.trim();
  }

  if (updateData.source !== undefined) {
    updateData.source = updateData.source?.trim() || null;
  }

  // Editing an article invalidates its previous approval.
  if (Object.keys(updateData).length > 0) {
    updateData.isApproved = false;
    updateData.isPublished = false;
    updateData.approvedBy = null;
    updateData.approvedAt = null;
    updateData.publishedAt = null;
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: updateData,
  });
};

// ======================================================
// 10. APPROVE AWARENESS ARTICLE
// ======================================================

export const approveAwarenessArticle = async (
  articleId,
  adminId
) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isApproved: true,
      approvedBy: adminId,
      approvedAt: new Date(),
    },
  });
};

// ======================================================
// 11. PUBLISH AWARENESS ARTICLE
// ======================================================

export const publishAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  if (!article.isApproved) {
    throw ApiError.badRequest(
      "Article must be approved before publication",
      "ARTICLE_NOT_APPROVED"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isPublished: true,
      publishedAt: new Date(),
    },
  });
};

// ======================================================
// 12. UNPUBLISH AWARENESS ARTICLE
// ======================================================

export const unpublishAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  return prisma.awarenessArticle.update({
    where: {
      id: articleId,
    },
    data: {
      isPublished: false,
      publishedAt: null,
    },
  });
};

// ======================================================
// 13. DELETE AWARENESS ARTICLE
// ======================================================

export const deleteAwarenessArticle = async (articleId) => {
  const article = await prisma.awarenessArticle.findUnique({
    where: {
      id: articleId,
    },
  });

  if (!article) {
    throw ApiError.notFound(
      "Awareness article not found",
      "ARTICLE_NOT_FOUND"
    );
  }

  await prisma.awarenessArticle.delete({
    where: {
      id: articleId,
    },
  });

  return {
    id: articleId,
  };
};
