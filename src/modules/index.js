
import express from "express";
import { authenticate } from "../middleware/auth.js";

import authRoutes from "./auth/auth.routes.js";
import citizenRoutes from "./citizens/citizens.routes.js";
import emergencyContactRoutes from "./emergency-contacts/emergency-contacts.routes.js";
import emergencyRoutes from "./emergencies/emergencies.routes.js";
import notificationRoutes from "./notifications/notifications.routes.js";
import awarenessRoutes from "./awareness/awareness.routes.js";

const router = express.Router();

// Public authentication routes
router.use("/auth", authRoutes);

// Protected citizen routes
router.use("/citizens", authenticate, citizenRoutes);
router.use("/emergency-contacts", authenticate, emergencyContactRoutes);
router.use("/emergencies", authenticate, emergencyRoutes);
router.use("/notifications", authenticate, notificationRoutes);
router.use("/awareness", authenticate, awarenessRoutes);

export default router;
