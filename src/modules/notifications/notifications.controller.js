
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  getMyNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "./notifications.service.js";

export const listMyNotifications = asyncHandler(async (req, res) => {
  const page = req.query.page || 1;
  const limit = req.query.limit || 20;

  const result = await getMyNotifications(
    req.user.id,
    page,
    limit
  );

  sendSuccess(res, {
    message: "Notifications retrieved successfully",
    data: result,
  });
});

export const getMyUnreadCount = asyncHandler(async (req, res) => {
  const count = await getUnreadNotificationCount(req.user.id);

  sendSuccess(res, {
    message: "Unread notification count retrieved successfully",
    data: {
      unreadCount: count,
    },
  });
});

export const markMyNotificationAsRead = asyncHandler(async (req, res) => {
  const notification = await markNotificationAsRead(
    req.user.id,
    req.params.id
  );

  sendSuccess(res, {
    message: "Notification marked as read",
    data: notification,
  });
});

export const markAllMyNotificationsAsRead = asyncHandler(
  async (req, res) => {
    const result = await markAllNotificationsAsRead(req.user.id);

    sendSuccess(res, {
      message: "All notifications marked as read",
      data: result,
    });
  }
);
