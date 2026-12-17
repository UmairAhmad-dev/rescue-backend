import express from "express";

import { searchHospitals } from "./hospital-finder.controller.js";

import {
  searchHospitalValidators,
} from "./hospital-finder.validators.js";

const router = express.Router();

router.get(
  "/",
  searchHospitalValidators,
  searchHospitals
);

export default router;