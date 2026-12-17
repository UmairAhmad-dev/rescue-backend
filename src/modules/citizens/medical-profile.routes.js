
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";

import {
  getMyMedicalProfile,
  saveMyMedicalProfile,
  deleteMyMedicalProfile,
} from "./medical-profile.controller.js";

import {
  saveMedicalProfileRules,
} from "./medical-profile.validators.js";

const router = express.Router();

// Only authenticated citizens can manage their medical profile.
router.use(authorize("CITIZEN"));

// Retrieve medical profile
router.get(
  "/",
  getMyMedicalProfile
);

// Create or update medical profile
router.put(
  "/",
  validate(saveMedicalProfileRules),
  saveMyMedicalProfile
);

// Delete medical profile
router.delete(
  "/",
  deleteMyMedicalProfile
);

export default router;
