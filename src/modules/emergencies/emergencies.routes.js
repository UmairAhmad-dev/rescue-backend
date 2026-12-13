
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { uploadEmergencyImages } from "../../middleware/upload.js";
import parseEmergencyAssessment from "../../middleware/parseEmergencyAssessment.js";

import {
  createEmergencyRules,
  emergencyIdRules,
  historyRules,
  cancelEmergencyRules,
} from "./emergencies.validators.js";

import {
  submitEmergency,
  listMyEmergencies,
  getMyEmergency,
  getMyEmergencyStatus,
  cancelMyEmergency,
} from "./emergencies.controller.js";

const router = express.Router();

router.use(authorize("CITIZEN"));

// Submit a new emergency request
router.post(
  "/",
  uploadEmergencyImages,
  parseEmergencyAssessment,
  validate(createEmergencyRules),
  submitEmergency
);

// View the citizen's emergency history
router.get(
  "/",
  validate(historyRules),
  listMyEmergencies
);

// View a specific emergency's current status
router.get(
  "/:id/status",
  validate(emergencyIdRules),
  getMyEmergencyStatus
);

// Cancel an emergency
router.patch(
  "/:id/cancel",
  validate(cancelEmergencyRules),
  cancelMyEmergency
);

// View complete details of a specific emergency
router.get(
  "/:id",
  validate(emergencyIdRules),
  getMyEmergency
);

export default router;
