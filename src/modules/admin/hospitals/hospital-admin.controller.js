import asyncHandler from "../../../utils/asyncHandler.js";
import { listHospitals, createHospitalWithAdmin, assignEmergencyToHospital } from "./hospital-admin.service.js";

export const getHospitals = asyncHandler(async (_req, res) => {
  const data = await listHospitals();
  res.status(200).json({ success: true, data });
});

export const createHospital = asyncHandler(async (req, res) => {
  const data = await createHospitalWithAdmin(req.body);
  res.status(201).json({ success: true, message: "Hospital and initial staff account created", data });
});

export const assignHospitalHandover = asyncHandler(async (req, res) => {
  const data = await assignEmergencyToHospital(req.params.emergencyId, req.body.hospitalId, req.user.id);
  res.status(201).json({ success: true, message: "Emergency assigned to hospital", data });
});
