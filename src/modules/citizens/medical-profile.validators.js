
import { body } from "express-validator";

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
  body("bloodGroup")
    .optional({ values: "falsy" })
    .trim()
    .isIn(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
    .withMessage("Select a valid blood group"),

  validateStringArray("conditions"),
  validateStringArray("allergies"),
  validateStringArray("medications"),

  body("medicalNotes")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Medical notes cannot exceed 2000 characters"),
];
