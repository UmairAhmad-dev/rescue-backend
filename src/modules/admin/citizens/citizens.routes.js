import express from "express";
import {
  getCitizens,
  getCitizen,
} from "./citizens.controller.js";

const router = express.Router();

router.get("/", getCitizens);
router.get("/:id", getCitizen);

export default router;
