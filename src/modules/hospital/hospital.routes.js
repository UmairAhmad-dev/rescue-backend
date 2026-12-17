import express from "express";
import { profile, handovers, updateHandover, updateCapacity } from "./hospital.controller.js";

const router = express.Router();
router.get("/profile", profile);
router.patch("/capacity", updateCapacity);
router.get("/handovers", handovers);
router.patch("/handovers/:id/status", updateHandover);
export default router;
