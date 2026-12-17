
import { body, param } from "express-validator";
import { PHONE_REGEX } from "../auth/auth.validators.js";

// Validate contact ID.
export const contactIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid emergency contact ID"),
];

// Create emergency contact.
export const createContactRules = [
  body("name")
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage(
      "Contact name must be between 2 and 100 characters"
    ),

  body("phone")
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid phone number"),

  body("relationship")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Relationship must be text")
    .bail()
    .trim()
    .isLength({ max: 50 })
    .withMessage("Relationship cannot exceed 50 characters"),

  body("isPrimary")
    .optional()
    .isBoolean()
    .withMessage("isPrimary must be true or false")
    .toBoolean(),
];

// Update emergency contact.
export const updateContactRules = [
  ...contactIdRules,

  body("name")
    .optional()
    .isString()
    .withMessage("Contact name must be text")
    .bail()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage(
      "Contact name must be between 2 and 100 characters"
    ),

  body("phone")
    .optional()
    .isString()
    .withMessage("Phone number must be text")
    .bail()
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid phone number"),

  body("relationship")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Relationship must be text")
    .bail()
    .trim()
    .isLength({ max: 50 })
    .withMessage("Relationship cannot exceed 50 characters"),

  body("isPrimary")
    .optional()
    .isBoolean()
    .withMessage("isPrimary must be true or false")
    .toBoolean(),
];
