import express from "express";
import {
  getEmergencies,
  getEmergency,
  changeEmergencyStatus,
} from "./emergencies.controller.js";

const router = express.Router();

router.get("/", getEmergencies);
router.get("/:id", getEmergency);
router.patch("/:id/status", changeEmergencyStatus);

export default router;
