export { getDashboardStats } from "./dashboard/dashboard.service.js";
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
