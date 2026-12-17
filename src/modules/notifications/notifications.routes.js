
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";

import {
  notificationIdRules,
  notificationPaginationRules,
} from "./notifications.validators.js";

import {
  listMyNotifications,
  getMyUnreadCount,
  markMyNotificationAsRead,
  markAllMyNotificationsAsRead,
} from "./notifications.controller.js";

const router = express.Router();

router.use(authorize("CITIZEN"));

router.get(
  "/",
  validate(notificationPaginationRules),
  listMyNotifications
);

router.get(
  "/unread-count",
  getMyUnreadCount
);

router.patch(
  "/read-all",
  markAllMyNotificationsAsRead
);

router.patch(
  "/:id/read",
  validate(notificationIdRules),
  markMyNotificationAsRead
);

export default router;
