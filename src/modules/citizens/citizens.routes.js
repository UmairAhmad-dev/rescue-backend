
import express from "express";

import { authorize } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { uploadAvatar } from "../../middleware/upload.js";

import {
  getMyProfile,
  updateMyProfile,
  uploadMyProfileImage,
  removeMyProfileImage,
} from "./citizens.controller.js";

import { updateProfileRules } from "./citizens.validators.js";
import medicalProfileRoutes from "./medical-profile.routes.js";

const router = express.Router();

router.use(authorize("CITIZEN"));

router.get("/profile", getMyProfile);

router.put(
  "/profile",
  validate(updateProfileRules),
  updateMyProfile
);

router.post(
  "/profile/image",
  uploadAvatar,
  uploadMyProfileImage
);

router.delete(
  "/profile/image",
  removeMyProfileImage
);

router.use("/medical-profile", medicalProfileRoutes);

export default router;
