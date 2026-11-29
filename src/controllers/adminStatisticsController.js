import { getAdminStatistics as fetchAdminStatistics } from "../services/adminStatisticsService.js";

export async function getAdminStatistics(req, res, next) {
  try {
    const statistics = await fetchAdminStatistics();

    return res.status(200).json({
      success: true,
      data: statistics,
    });
  } catch (error) {
    next(error);
  }
}
