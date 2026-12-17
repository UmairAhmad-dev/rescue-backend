
export { dashboard } from "./dashboard/dashboard.controller.js";

export {
  getEmergencies,
  getEmergency,
  changeEmergencyStatus,
} from "./emergencies/emergencies.controller.js";

export {
  getCitizens,
  getCitizen,
} from "./citizens/citizens.controller.js";

export {
  getAwarenessArticles,
  createArticle,
  updateArticle,
  approveArticle,
  publishArticle,
  unpublishArticle,
  deleteArticle,
} from "./awareness/awareness.controller.js";

export { analyticsOverview } from "./analytics/analytics.controller.js";
