
import { body } from "express-validator";

const PHONE_REGEX = /^\+?[0-9]{10,15}$/;

export const registerRules = [
  body("fullName")
    .trim()
    .isLength({ min: 2, max: 100 })
    .withMessage("Full name must be between 2 and 100 characters"),

  body("address")
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage("Address must be between 5 and 255 characters"),

  body("email")
    .trim()
    .isEmail()
    .withMessage("Enter a valid email address")
    .normalizeEmail(),

  body("phone")
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid phone number"),

  body("password")
    .isLength({ min: 8, max: 72 })
    .withMessage("Password must be between 8 and 72 characters"),

  body("emergencyContactNumber")
    .optional({ values: "falsy" })
    .trim()
    .matches(PHONE_REGEX)
    .withMessage("Enter a valid emergency contact number"),
];

export const loginRules = [
  body("identifier")
    .trim()
    .notEmpty()
    .withMessage("Email or phone number is required"),

  body("password")
    .notEmpty()
    .withMessage("Password is required"),
];

export { PHONE_REGEX };
