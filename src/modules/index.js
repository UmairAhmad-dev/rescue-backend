import express from "express";
import { authenticate, authorize } from "../middleware/auth.js";

import authRoutes from "./auth/auth.routes.js";
import citizenRoutes from "./citizens/citizens.routes.js";
import emergencyContactRoutes from "./emergency-contacts/emergency-contacts.routes.js";
import emergencyRoutes from "./emergencies/emergencies.routes.js";
import notificationRoutes from "./notifications/notifications.routes.js";
import awarenessRoutes from "./awareness/awareness.routes.js";
import hospitalFinderRoutes from "./hospital-finder/hospital-finder.routes.js";
import adminRoutes from "./admin/admin.routes.js";
import hospitalRoutes from "./hospital/hospital.routes.js";

const router = express.Router();

// Public authentication routes
router.use("/auth", authRoutes);

// Protected citizen routes
router.use("/citizens", authenticate, citizenRoutes);
router.use("/emergency-contacts", authenticate, emergencyContactRoutes);
router.use("/emergencies", authenticate, emergencyRoutes);
router.use("/notifications", authenticate, notificationRoutes);
router.use("/awareness", authenticate, awarenessRoutes);

// Citizen Hospital Finder
router.use("/hospital-finder", authenticate, hospitalFinderRoutes);

// Protected admin routes (ADMIN role only)
router.use("/admin", authenticate, authorize("ADMIN"), adminRoutes);

// Separate hospital staff portal; records are scoped to the authenticated hospital membership.
router.use("/hospital", authenticate, authorize("HOSPITAL"), hospitalRoutes);

export default router;