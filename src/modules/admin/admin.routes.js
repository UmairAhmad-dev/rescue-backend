
import express from "express";

import dashboardRoutes from "./dashboard/dashboard.routes.js";
import emergencyRoutes from "./emergencies/emergencies.routes.js";
import citizenRoutes from "./citizens/citizens.routes.js";
import awarenessRoutes from "./awareness/awareness.routes.js";
import analyticsRoutes from "./analytics/analytics.routes.js";
import hospitalAdminRoutes from "./hospitals/hospital-admin.routes.js";

const router = express.Router();

router.use("/dashboard", dashboardRoutes);
router.use("/emergencies", emergencyRoutes);
router.use("/citizens", citizenRoutes);
router.use("/awareness", awarenessRoutes);
router.use("/analytics", analyticsRoutes);
router.use("/hospitals", hospitalAdminRoutes);

export default router;
