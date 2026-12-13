
import express from "express";
import { authenticate } from "../middleware/auth.js";

import authRoutes from "./auth/auth.routes.js";
import citizenRoutes from "./citizens/citizens.routes.js";
import emergencyContactRoutes from "./emergency-contacts/emergency-contacts.routes.js";
import emergencyRoutes from "./emergencies/emergencies.routes.js";

const router = express.Router();

router.use("/auth", authRoutes);
router.use("/citizens", authenticate, citizenRoutes);
router.use("/emergency-contacts", authenticate, emergencyContactRoutes);
router.use("/emergencies", authenticate, emergencyRoutes);

export default router;
