import express from "express";
import { getAdminStatistics } from "../controllers/adminStatisticsController.js";
import { authenticate, authorize } from "../middlewares/Auth.js";

const router = express.Router();

router.get("/statistics", authenticate, authorize("admin"), getAdminStatistics);

export default router;
