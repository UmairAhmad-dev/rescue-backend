
import { body, param } from "express-validator";
import { PHONE_REGEX } from "../auth/auth.validators.js";

export const contactIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid emergency contact ID"),
];

export const createContactRules = [
  body("name")
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Contact name must be between 2 and 100 characters"),

  body("phone")
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid phone number"),

  body("relationship")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 50 })
    .withMessage("Relationship cannot exceed 50 characters"),

  body("isPrimary")
    .optional()
    .isBoolean()
    .withMessage("isPrimary must be true or false"),
];

export const updateContactRules = [
  ...contactIdRules,

  body("name")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Contact name must be between 2 and 100 characters"),

  body("phone")
    .optional()
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid phone number"),

  body("relationship")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 50 })
    .withMessage("Relationship cannot exceed 50 characters"),

  body("isPrimary")
    .optional()
    .isBoolean()
    .withMessage("isPrimary must be true or false"),
];
