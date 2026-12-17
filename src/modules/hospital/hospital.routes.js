import express from "express";
import { profile, handovers, updateHandover } from "./hospital.controller.js";

const router = express.Router();
router.get("/profile", profile);
router.get("/handovers", handovers);
router.patch("/handovers/:id/status", updateHandover);
export default router;
