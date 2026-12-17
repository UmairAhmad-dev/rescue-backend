
import { param, query } from "express-validator";

export const articleIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid article ID"),
];

export const articleListRules = [
  query("category")
    .optional()
    .isIn([
      "EMERGENCY_GUIDE",
      "FIRST_AID",
      "APP_GUIDE",
      "SAFETY_TIPS",
    ])
    .withMessage("Invalid article category"),

  query("language")
    .optional()
    .isIn(["en", "ur"])
    .withMessage("Language must be en or ur"),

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
