
import { body, param, query } from "express-validator";

const EMERGENCY_TYPES = [
  "MEDICAL",
  "ROAD_ACCIDENT",
  "FIRE",
  "RESCUE",
  "OTHER",
];

const REPORTING_TYPES = [
  "SELF",
  "SOMEONE_ELSE",
];

const OFFLINE_CALL_STATUSES = [
  "REPORTED",
  "NOT_REPORTED",
  "UNKNOWN",
];

// ======================================================
// COMMON EMERGENCY VALIDATION
// ======================================================

const commonEmergencyRules = [
  body("type")
    .exists()
    .withMessage("Emergency type is required")
    .bail()
    .isString()
    .withMessage("Emergency type must be text")
    .bail()
    .trim()
    .isIn(EMERGENCY_TYPES)
    .withMessage("Select a valid emergency type"),

  body("reportingType")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Reporting type must be text")
    .bail()
    .trim()
    .isIn(REPORTING_TYPES)
    .withMessage("Reporting type must be SELF or SOMEONE_ELSE"),

  body("latitude")
    .exists()
    .withMessage("Latitude is required")
    .bail()
    .notEmpty()
    .withMessage("Latitude cannot be empty")
    .bail()
    .isFloat({ min: -90, max: 90 })
    .withMessage("Latitude must be between -90 and 90")
    .toFloat(),

  body("longitude")
    .exists()
    .withMessage("Longitude is required")
    .bail()
    .notEmpty()
    .withMessage("Longitude cannot be empty")
    .bail()
    .isFloat({ min: -180, max: 180 })
    .withMessage("Longitude must be between -180 and 180")
    .toFloat(),

  body("accuracy")
    .optional({ values: "falsy" })
    .isFloat({ min: 0 })
    .withMessage("Accuracy must be zero or a positive number")
    .toFloat(),

  body("address")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Address must be text")
    .bail()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Address cannot exceed 500 characters"),

  body("description")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Description must be text")
    .bail()
    .trim()
    .isLength({ max: 2000 })
    .withMessage("Description cannot exceed 2000 characters"),

  body("affectedCount")
    .optional({ values: "falsy" })
    .isInt({ min: 1, max: 1000 })
    .withMessage("Affected count must be between 1 and 1000")
    .toInt(),

  body("patientName")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Patient name must be text")
    .bail()
    .trim()
    .isLength({ max: 100 })
    .withMessage("Patient name cannot exceed 100 characters"),

  body("patientAge")
    .optional({ values: "falsy" })
    .isInt({ min: 0, max: 120 })
    .withMessage("Patient age must be between 0 and 120")
    .toInt(),

  body("patientNotes")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Patient notes must be text")
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Patient notes cannot exceed 1000 characters"),

  body("idempotencyKey")
    .optional({ values: "falsy" })
    .isUUID()
    .withMessage("Idempotency key must be a valid UUID"),

  body("assessment")
    .optional({ values: "falsy" })
    .isObject({ strict: true })
    .withMessage("Assessment must be an object"),

  body("assessment.patientConscious")
    .optional({ values: "falsy" })
    .isBoolean()
    .withMessage("Patient consciousness must be true or false")
    .toBoolean(),

  body("assessment.breathingNormally")
    .optional({ values: "falsy" })
    .isBoolean()
    .withMessage("Breathing status must be true or false")
    .toBoolean(),

  body("assessment.severeBleeding")
    .optional({ values: "falsy" })
    .isBoolean()
    .withMessage("Severe bleeding must be true or false")
    .toBoolean(),

  body("assessment.immediateDanger")
    .optional({ values: "falsy" })
    .isBoolean()
    .withMessage("Immediate danger must be true or false")
    .toBoolean(),

  body("assessment.additionalDetails")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Additional details must be text")
    .bail()
    .trim()
    .isLength({ max: 1000 })
    .withMessage("Additional details cannot exceed 1000 characters"),

  body("medicalInfoConsent")
    .optional({ values: "falsy" })
    .isBoolean()
    .withMessage("Medical information consent must be true or false")
    .toBoolean(),
];

// ======================================================
// ONLINE SOS VALIDATION
// POST /api/emergencies
// ======================================================

export const createEmergencyRules = [
  ...commonEmergencyRules,
];

// ======================================================
// OFFLINE SOS SYNCHRONIZATION VALIDATION
// POST /api/emergencies/sync
// ======================================================

export const offlineEmergencySyncRules = [
  ...commonEmergencyRules,

  body("idempotencyKey")
    .exists()
    .withMessage("Idempotency key is required")
    .bail()
    .notEmpty()
    .withMessage("Idempotency key cannot be empty")
    .bail()
    .isUUID()
    .withMessage("Idempotency key must be a valid UUID"),

  body("occurredAt")
    .exists()
    .withMessage("Original emergency date and time is required")
    .bail()
    .notEmpty()
    .withMessage("Original emergency date and time cannot be empty")
    .bail()
    .isISO8601({ strict: true })
    .withMessage("Occurred time must be a valid ISO 8601 date"),

  body("offlineCallStatus")
    .exists()
    .withMessage("Offline call status is required")
    .bail()
    .isString()
    .withMessage("Offline call status must be text")
    .bail()
    .trim()
    .isIn(OFFLINE_CALL_STATUSES)
    .withMessage(
      "Call status must be REPORTED, NOT_REPORTED, or UNKNOWN"
    ),
];

// ======================================================
// EMERGENCY ID VALIDATION
// ======================================================

export const emergencyIdRules = [
  param("id")
    .isUUID()
    .withMessage("Invalid emergency ID"),
];

// ======================================================
// EMERGENCY HISTORY PAGINATION
// ======================================================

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

// ======================================================
// EMERGENCY CANCELLATION
// ======================================================

export const cancelEmergencyRules = [
  ...emergencyIdRules,

  body("reason")
    .optional({ values: "falsy" })
    .isString()
    .withMessage("Cancellation reason must be text")
    .bail()
    .trim()
    .isLength({ max: 500 })
    .withMessage("Cancellation reason cannot exceed 500 characters"),
];
