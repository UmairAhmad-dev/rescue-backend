
import prisma from "../../config/prisma.js";
import ApiError from "../../utils/ApiError.js";

const notificationSelect = {
  id: true,
  type: true,
  title: true,
  body: true,
  isRead: true,
  emergencyId: true,
  createdAt: true,
};

export const getMyNotifications = async (userId, page = 1, limit = 20) => {
  const skip = (page - 1) * limit;

  const [notifications, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId },
      select: notificationSelect,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),

    prisma.notification.count({
      where: { userId },
    }),

    prisma.notification.count({
      where: {
        userId,
        isRead: false,
      },
    }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getUnreadNotificationCount = async (userId) => {
  return prisma.notification.count({
    where: {
      userId,
      isRead: false,
    },
  });
};

export const markNotificationAsRead = async (userId, notificationId) => {
  const result = await prisma.notification.updateMany({
    where: {
      id: notificationId,
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
    },
  });

  if (result.count === 0) {
    const existing = await prisma.notification.findFirst({
      where: {
        id: notificationId,
        userId,
      },
      select: notificationSelect,
    });

    if (!existing) {
      throw ApiError.notFound(
        "Notification not found",
        "NOTIFICATION_NOT_FOUND"
      );
    }

    return existing;
  }

  return prisma.notification.findFirst({
    where: {
      id: notificationId,
      userId,
    },
    select: notificationSelect,
  });
};

export const markAllNotificationsAsRead = async (userId) => {
  const result = await prisma.notification.updateMany({
    where: {
      userId,
      isRead: false,
    },
    data: {
      isRead: true,
    },
  });

  return {
    updatedCount: result.count,
  };
};
