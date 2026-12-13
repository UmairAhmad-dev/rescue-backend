
import asyncHandler from "../../utils/asyncHandler.js";
import { sendSuccess } from "../../utils/response.js";

import {
  getProfile,
  updateProfile,
  uploadProfileImage,
  removeProfileImage,
} from "./citizens.service.js";

export const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await getProfile(req.user.id);

  sendSuccess(res, {
    message: "Profile retrieved successfully",
    data: profile,
  });
});

export const updateMyProfile = asyncHandler(async (req, res) => {
  const profile = await updateProfile(req.user.id, req.body);

  sendSuccess(res, {
    message: "Profile updated successfully",
    data: profile,
  });
});

export const uploadMyProfileImage = asyncHandler(async (req, res) => {
  const profile = await uploadProfileImage(req.user.id, req.file);

  sendSuccess(res, {
    message: "Profile picture uploaded successfully",
    data: profile,
  });
});

export const removeMyProfileImage = asyncHandler(async (req, res) => {
  const profile = await removeProfileImage(req.user.id);

  sendSuccess(res, {
    message: "Profile picture removed successfully",
    data: profile,
  });
});
