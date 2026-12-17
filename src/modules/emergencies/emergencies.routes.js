
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { uploadEmergencyImages } from "../../middleware/upload.js";
import parseEmergencyAssessment from "../../middleware/parseEmergencyAssessment.js";

import {
  createEmergencyRules,
  offlineEmergencySyncRules,
  emergencyIdRules,
  historyRules,
  cancelEmergencyRules,
} from "./emergencies.validators.js";

import {
  submitEmergency,
  syncMyOfflineEmergency,
  listMyEmergencies,
  getMyEmergency,
  getMyEmergencyStatus,
  cancelMyEmergency,
} from "./emergencies.controller.js";

const router = express.Router();

// Only authenticated citizens can access these endpoints.
router.use(authorize("CITIZEN"));

// ======================================================
// OFFLINE SOS SYNCHRONIZATION
// POST /api/emergencies/sync
// ======================================================

router.post(
  "/sync",
  uploadEmergencyImages,
  parseEmergencyAssessment,
  validate(offlineEmergencySyncRules),
  syncMyOfflineEmergency
);

// ======================================================
// ONLINE SOS SUBMISSION
// POST /api/emergencies
// ======================================================

router.post(
  "/",
  uploadEmergencyImages,
  parseEmergencyAssessment,
  validate(createEmergencyRules),
  submitEmergency
);

// ======================================================
// EMERGENCY HISTORY
// GET /api/emergencies
// ======================================================

router.get(
  "/",
  validate(historyRules),
  listMyEmergencies
);

// ======================================================
// EMERGENCY STATUS
// GET /api/emergencies/:id/status
// ======================================================

router.get(
  "/:id/status",
  validate(emergencyIdRules),
  getMyEmergencyStatus
);

// ======================================================
// CANCEL EMERGENCY
// PATCH /api/emergencies/:id/cancel
// ======================================================

router.patch(
  "/:id/cancel",
  validate(cancelEmergencyRules),
  cancelMyEmergency
);

// ======================================================
// EMERGENCY DETAILS
// GET /api/emergencies/:id
// ======================================================

router.get(
  "/:id",
  validate(emergencyIdRules),
  getMyEmergency
);

export default router;
