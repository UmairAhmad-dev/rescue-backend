
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  getMedicalProfile,
  saveMedicalProfile,
  deleteMedicalProfile,
} from "./medical-profile.service.js";

export const getMyMedicalProfile = asyncHandler(async (req, res) => {
  const profile = await getMedicalProfile(req.user.id);

  sendSuccess(res, {
    message: profile
      ? "Medical profile retrieved successfully"
      : "No medical profile has been created yet",
    data: profile,
  });
});

export const saveMyMedicalProfile = asyncHandler(async (req, res) => {
  const profile = await saveMedicalProfile(req.user.id, req.body);

  sendSuccess(res, {
    message: "Medical profile saved successfully",
    data: profile,
  });
});

export const deleteMyMedicalProfile = asyncHandler(async (req, res) => {
  const result = await deleteMedicalProfile(req.user.id);

  sendSuccess(res, {
    message: "Medical profile deleted successfully",
    data: result,
  });
});
