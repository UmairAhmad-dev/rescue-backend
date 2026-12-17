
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

function normalizePositiveInteger(value, fallback) {
  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0
    ? number
    : fallback;
}

export const getMyNotifications = async (
  userId,
  page = 1,
  limit = 20
) => {
  // Express query parameters may arrive as strings.
  const safePage = normalizePositiveInteger(page, 1);
  const safeLimit = normalizePositiveInteger(limit, 20);

  const skip = (safePage - 1) * safeLimit;

  const [notifications, total, unreadCount] =
    await prisma.$transaction([
      prisma.notification.findMany({
        where: { userId },
        select: notificationSelect,
        orderBy: { createdAt: "desc" },
        skip,
        take: safeLimit,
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
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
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

export const markNotificationAsRead = async (
  userId,
  notificationId
) => {
  const notification = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      userId,
    },
    select: notificationSelect,
  });

  if (!notification) {
    throw ApiError.notFound(
      "Notification not found",
      "NOTIFICATION_NOT_FOUND"
    );
  }

  if (notification.isRead) {
    return notification;
  }

  return prisma.notification.update({
    where: {
      id: notificationId,
    },
    data: {
      isRead: true,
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
