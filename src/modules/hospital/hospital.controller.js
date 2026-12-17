import asyncHandler from "../../utils/asyncHandler.js";
import { getHospitalProfile, getHospitalHandovers, updateHospitalHandover, updateHospitalCapacity } from "./hospital.service.js";

export const profile = asyncHandler(async (req, res) => {
  const data = await getHospitalProfile(req.user.id);
  res.status(200).json({ success: true, data });
});

export const handovers = asyncHandler(async (req, res) => {
  const data = await getHospitalHandovers(req.user.id, req.query.status);
  res.status(200).json({ success: true, data });
});

export const updateHandover = asyncHandler(async (req, res) => {
  const data = await updateHospitalHandover(req.user.id, req.params.id, req.body.status, req.body.hospitalNote);
  res.status(200).json({ success: true, message: "Handover updated", data });
});

export const updateCapacity = asyncHandler(async (req, res) => {
  const data = await updateHospitalCapacity(req.user.id, req.body.totalBeds, req.body.availableBeds);
  res.status(200).json({ success: true, message: "Hospital bed capacity updated", data });
});
