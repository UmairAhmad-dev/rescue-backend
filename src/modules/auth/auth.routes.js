import express from "express";

import { validate } from "../../middleware/validate.js";
import { authLimiter } from "../../middleware/rateLimiter.js";

import { registerRules, loginRules } from "./auth.validators.js";
import { register, login, adminLogin, hospitalLogin } from "./auth.controller.js";

const router = express.Router();

router.post("/register", authLimiter, validate(registerRules), register);
router.post("/login", authLimiter, validate(loginRules), login);
router.post("/admin/login", authLimiter, validate(loginRules), adminLogin);
router.post("/hospital/login", authLimiter, validate(loginRules), hospitalLogin);

export default router;
