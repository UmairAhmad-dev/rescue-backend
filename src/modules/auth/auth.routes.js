
import express from "express";
import { validate } from "../../middleware/validate.js";
import { authLimiter } from "../../middleware/rateLimiter.js";

import {
  registerRules,
  loginRules,
} from "./auth.validators.js";

import {
  register,
  login,
} from "./auth.controller.js";

const router = express.Router();

router.post(
  "/register",
  authLimiter,
  validate(registerRules),
  register
);

router.post(
  "/login",
  authLimiter,
  validate(loginRules),
  login
);

export default router;
