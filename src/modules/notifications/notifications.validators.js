
import { param, query } from "express-validator";

export const notificationIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid notification ID"),
];

export const notificationPaginationRules = [
  query("page")
    .optional()
    .isInt({ min: 1, max: 1000000 })
    .withMessage("Page must be a positive number")
    .toInt(),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Limit must be between 1 and 50")
    .toInt(),
];
