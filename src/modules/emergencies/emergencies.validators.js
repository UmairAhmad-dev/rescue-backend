
import { body, param, query } from "express-validator";

const EMERGENCY_TYPES = [
  "MEDICAL",
  "ROAD_ACCIDENT",
  "FIRE",
  "RESCUE",
  "OTHER",
];

export const createEmergencyRules = [
  // Emergency type
  body("type")
    .trim()
    .isIn(EMERGENCY_TYPES)
    .withMessage("Select a valid emergency type"),

  // GPS latitude
  body("latitude")
    .notEmpty()
    .withMessage("Latitude is required")
    .bail()
    .isFloat({ min: -90, max: 90 })
    .withMessage("Latitude must be between -90 and 90")
    .toFloat(),

  // GPS longitude
  body("longitude")
    .notEmpty()
    .withMessage("Longitude is required")
    .bail()
    .isFloat({ min: -180, max: 180 })
    .withMessage("Longitude must be between -180 and 180")
    .toFloat(),

  // GPS accuracy
  body("accuracy")
    .optional()
    .isFloat({ min: 0 })
    .withMessage("Accuracy must be a positive number")
    .toFloat(),

  // Location address
  body("address")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Address cannot exceed 500 characters"),

  // Emergency description
  body("description")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Description cannot exceed 2000 characters"),

  // Number of affected people
  body("affectedCount")
    .optional()
    .isInt({ min: 1, max: 1000 })
    .withMessage("Affected count must be between 1 and 1000")
    .toInt(),

  // Patient information
  body("patientName")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 100 })
    .withMessage("Patient name cannot exceed 100 characters"),

  body("patientAge")
    .optional()
    .isInt({ min: 0, max: 120 })
    .withMessage("Patient age must be between 0 and 120")
    .toInt(),

  body("patientNotes")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Patient notes cannot exceed 1000 characters"),

  // Idempotency key to prevent duplicate emergency requests
  body("idempotencyKey")
    .optional({ values: "falsy" })
    .isUUID()
    .withMessage("Idempotency key must be a valid UUID"),

  // Emergency assessment object
  // The parsing middleware converts multipart JSON strings into objects.
  body("assessment")
    .optional()
    .isObject({ strict: true })
    .withMessage("Assessment must be an object"),

  // Patient consciousness
  body("assessment.patientConscious")
    .optional()
    .isBoolean()
    .withMessage("Patient consciousness must be true or false")
    .toBoolean(),

  // Normal breathing
  body("assessment.breathingNormally")
    .optional()
    .isBoolean()
    .withMessage("Breathing status must be true or false")
    .toBoolean(),

  // Severe bleeding
  body("assessment.severeBleeding")
    .optional()
    .isBoolean()
    .withMessage("Severe bleeding must be true or false")
    .toBoolean(),

  // Immediate danger
  body("assessment.immediateDanger")
    .optional()
    .isBoolean()
    .withMessage("Immediate danger must be true or false")
    .toBoolean(),

  // Additional assessment details
  body("assessment.additionalDetails")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Additional details must be text")
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Additional details cannot exceed 1000 characters"),

  // Explicit medical information consent
  body("medicalInfoConsent")
    .optional()
    .isBoolean()
    .withMessage("Medical information consent must be true or false")
    .toBoolean(),
];

// Emergency ID validation
export const emergencyIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid emergency ID"),
];

// Emergency history pagination
export const historyRules = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive number")
    .toInt(),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 50 })
    .withMessage("Limit must be between 1 and 50")
    .toInt(),
];

// Emergency cancellation validation
export const cancelEmergencyRules = [
  ...emergencyIdRules,

  body("reason")
    .optional({ values: "falsy" })
    .trim()
    .isLength({ max: 500 })
    .withMessage("Cancellation reason cannot exceed 500 characters"),
];
