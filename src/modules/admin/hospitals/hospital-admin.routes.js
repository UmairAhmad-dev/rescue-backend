import express from "express";
import { getHospitals, createHospital, assignHospitalHandover } from "./hospital-admin.controller.js";

const router = express.Router();
router.get("/", getHospitals);
router.post("/", createHospital);
router.post("/emergencies/:emergencyId/handovers", assignHospitalHandover);
export default router;
