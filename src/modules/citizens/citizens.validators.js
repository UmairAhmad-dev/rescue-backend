
import { body } from "express-validator";
import { PHONE_REGEX } from "../auth/auth.validators.js";

export const updateProfileRules = [
  body("fullName")
    .optional()
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),

  body("address")
    .optional()
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage("Address must be between 5 and 255 characters"),

  body("emergencyContactNumber")
    .optional({ values: "falsy" })
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid emergency contact number"),
];
