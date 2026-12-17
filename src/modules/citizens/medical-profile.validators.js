
import { body } from "express-validator";

const BLOOD_GROUPS = [
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

const validateStringArray = (field) =>
  body(field)
    .optional()
    .isArray({ max: 30 })
    .withMessage(`${field} must be an array`)
    .bail()
    .custom((values) =>
      values.every(
        (value) =>
          typeof value === "string" &&
          value.trim().length >= 1 &&
          value.trim().length <= 100
      )
    )
    .withMessage(`${field} must contain valid text values`)
    .customSanitizer((values) =>
      values.map((value) => value.trim())
    );

export const saveMedicalProfileRules = [
  // Blood group
  body("bloodGroup")
    .optional({ values: "falsy" })
    .trim()
    .isIn(BLOOD_GROUPS)
    .withMessage("Select a valid blood group"),

  // Medical conditions
  validateStringArray("conditions"),

  // Allergies
  validateStringArray("allergies"),

  // Current medications
  validateStringArray("medications"),

  // Additional medical notes
  body("medicalNotes")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Medical notes must be text")
    .bail()
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Medical notes cannot exceed 2000 characters"),
];
