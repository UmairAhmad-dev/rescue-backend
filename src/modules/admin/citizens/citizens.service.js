import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";
import { parsePagination } from "../shared/admin.helpers.js";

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
      medicalProfile: true,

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
    medicalProfile: citizen.medicalProfile,

    totalEmergencies: citizen._count.emergencies,
    recentEmergencies: citizen.emergencies,
  };
};

// ======================================================



