import fs from "node:fs";

const sourcePath = "src/modules/admin/admin.service.js";
const source = fs.readFileSync(sourcePath, "utf8");

function extract(startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  if (start === -1) throw new Error(`Missing section: ${startMarker}`);

  const end = endMarker ? source.indexOf(endMarker, start) : source.length;
  if (end === -1) throw new Error(`Missing end section: ${endMarker}`);

  return source.slice(start, end).trim();
}

const dashboard = extract(
  "// 1. ADMIN DASHBOARD",
  "// 2. GET ALL EMERGENCIES"
);

const emergencies = extract(
  "// 2. GET ALL EMERGENCIES",
  "// 5. GET ALL CITIZENS"
);

const citizens = extract(
  "// 5. GET ALL CITIZENS",
  "// 7. GET ALL AWARENESS ARTICLES (ADMIN)"
);

const awareness = extract(
  "// 7. GET ALL AWARENESS ARTICLES (ADMIN)"
);

fs.writeFileSync(
  "src/modules/admin/dashboard/dashboard.service.js",
  `import prisma from "../../../config/prisma.js";
import { EMERGENCY_STATUSES } from "../shared/admin.helpers.js";

${dashboard}
`
);

fs.writeFileSync(
  "src/modules/admin/emergencies/emergencies.service.js",
  `import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";
import {
  EMERGENCY_STATUSES,
  EMERGENCY_TYPES,
  STATUS_TRANSITIONS,
  STATUS_NOTIFICATION,
  parsePagination,
  getLatestLocation,
  emergencyListInclude,
} from "../shared/admin.helpers.js";

${emergencies}
`
);

fs.writeFileSync(
  "src/modules/admin/citizens/citizens.service.js",
  `import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";
import { parsePagination } from "../shared/admin.helpers.js";

${citizens}
`
);

fs.writeFileSync(
  "src/modules/admin/awareness/awareness.service.js",
  `import prisma from "../../../config/prisma.js";
import ApiError from "../../../utils/ApiError.js";

${awareness}
`
);

// Keep old imports working while the rest of the backend is migrated.
fs.writeFileSync(
  sourcePath,
  `export { getDashboardStats } from "./dashboard/dashboard.service.js";
export {
  getAllEmergencies,
  getEmergencyDetails,
  updateEmergencyStatus,
} from "./emergencies/emergencies.service.js";
export {
  getAllCitizens,
  getCitizenDetails,
} from "./citizens/citizens.service.js";
export {
  getAllAwarenessArticles,
  createAwarenessArticle,
  updateAwarenessArticle,
  approveAwarenessArticle,
  publishAwarenessArticle,
  unpublishAwarenessArticle,
  deleteAwarenessArticle,
} from "./awareness/awareness.service.js";
`
);

console.log("Admin services separated successfully.");
