import asyncHandler from "../../../utils/asyncHandler.js";
import {
  getAllEmergencies,
  getEmergencyDetails,
  updateEmergencyStatus,
} from "./emergencies.service.js";

export const getEmergencies = asyncHandler(async (req, res) => {
  const data = await getAllEmergencies(req.query);
  res.status(200).json({
    success: true,
    message: "Emergencies retrieved successfully",
    data,
  });
});

export const getEmergency = asyncHandler(async (req, res) => {
  const data = await getEmergencyDetails(req.params.id);
  res.status(200).json({
    success: true,
    message: "Emergency details retrieved successfully",
    data,
  });
});

export const changeEmergencyStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;

  if (!status || typeof status !== "string") {
    return res.status(400).json({
      success: false,
      error: {
        code: "STATUS_REQUIRED",
        message: "A valid emergency status is required",
      },
    });
  }

  const data = await updateEmergencyStatus(
    req.params.id,
    status,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: data.message,
    data,
  });
});
