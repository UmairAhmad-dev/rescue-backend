
import express from "express";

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

router.get("/", getMyMedicalProfile);

router.put(
  "/",
  validate(saveMedicalProfileRules),
  saveMyMedicalProfile
);

router.delete("/", deleteMyMedicalProfile);

export default router;
