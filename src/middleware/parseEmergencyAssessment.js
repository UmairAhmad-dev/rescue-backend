
import fs from "fs/promises";
import ApiError from "../utils/ApiError.js";

const removeUploadedFiles = async (files = []) => {
  await Promise.all(
    files.map(async (file) => {
      try {
        await fs.unlink(file.path);
      } catch (error) {
        if (error.code !== "ENOENT") {
          console.error("Could not remove uploaded file:", error);
        }
      }
    })
  );
};

const parseEmergencyAssessment = async (req, res, next) => {
  try {
    const assessment = req.body.assessment;

    // No assessment was provided.
    if (assessment === undefined || assessment === "") {
      return next();
    }

    // Multipart form-data sends objects as strings.
    if (typeof assessment === "string") {
      req.body.assessment = JSON.parse(assessment);
    }

    const parsedAssessment = req.body.assessment;

    // Only a plain object is accepted.
    if (
      parsedAssessment === null ||
      typeof parsedAssessment !== "object" ||
      Array.isArray(parsedAssessment)
    ) {
      throw new Error("Assessment must be a JSON object");
    }

    next();
  } catch (error) {
    await removeUploadedFiles(req.files || []);

    next(
      ApiError.badRequest(
        "Assessment must contain valid JSON object data",
        "INVALID_ASSESSMENT"
      )
    );
  }
};

export default parseEmergencyAssessment;
