import User from "../models/User.js";
import Course from "../models/course.js";
import Enrollment from "../models/Enrollment.js";
import Feedback from "../models/Feedback.js";

function getCountsByKey(results) {
  return Object.fromEntries(results.map(({ _id, count }) => [_id, count]));
}

export async function getAdminStatistics() {
  const [usersByRoleAndStatus, courseStatuses, enrollmentStatuses, learning, feedback] =
    await Promise.all([
      User.aggregate([
        {
          $group: {
            _id: { role: "$role", accountStatus: "$accountStatus" },
            count: { $sum: 1 },
          },
        },
      ]),
      Course.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Enrollment.aggregate([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      Enrollment.aggregate([
        { $match: { status: { $in: ["active", "completed"] } } },
        {
          $lookup: {
            from: "progresses",
            let: { enrollmentId: "$_id" },
            pipeline: [
              { $match: { $expr: { $eq: ["$enrollment", "$$enrollmentId"] } } },
              { $project: { percent: 1 } },
            ],
            as: "progressRecords",
          },
        },
        {
          $addFields: {
            learnerProgress: {
              $ifNull: [{ $arrayElemAt: ["$progressRecords.percent", 0] }, 0],
            },
          },
        },
        {
          $group: {
            _id: null,
            averageProgress: { $avg: "$learnerProgress" },
          },
        },
      ]),
      Feedback.aggregate([
        {
          $group: {
            _id: null,
            total: { $sum: 1 },
            ratedCount: {
              $sum: { $cond: [{ $isNumber: "$rating" }, 1, 0] },
            },
            averageRating: { $avg: "$rating" },
          },
        },
      ]),
    ]);

  const byRole = { learner: 0, trainer: 0, admin: 0 };
  let activeUsers = 0;
  let suspendedUsers = 0;

  for (const { _id, count } of usersByRoleAndStatus) {
    byRole[_id.role] = (byRole[_id.role] ?? 0) + count;
    if (_id.accountStatus === "active") activeUsers += count;
    if (_id.accountStatus === "suspended") suspendedUsers += count;
  }

  const byCourseStatus = getCountsByKey(courseStatuses);
  const byEnrollmentStatus = getCountsByKey(enrollmentStatuses);
  const totalEnrollments = enrollmentStatuses.reduce(
    (total, { count }) => total + count,
    0,
  );
  const completedEnrollments = byEnrollmentStatus.completed ?? 0;
  const feedbackStatistics = feedback[0] ?? {
    total: 0,
    ratedCount: 0,
    averageRating: null,
  };

  return {
    users: {
      total: activeUsers + suspendedUsers,
      active: activeUsers,
      suspended: suspendedUsers,
      byRole,
    },
    courses: {
      total: courseStatuses.reduce((total, { count }) => total + count, 0),
      byStatus: {
        draft: byCourseStatus.draft ?? 0,
        published: byCourseStatus.published ?? 0,
        archived: byCourseStatus.archived ?? 0,
      },
    },
    enrollments: {
      total: totalEnrollments,
      byStatus: {
        active: byEnrollmentStatus.active ?? 0,
        completed: completedEnrollments,
        dropped: byEnrollmentStatus.dropped ?? 0,
      },
      completionRate: totalEnrollments
        ? Math.round((completedEnrollments / totalEnrollments) * 100)
        : 0,
    },
    learning: {
      averageProgress: Math.round(learning[0]?.averageProgress ?? 0),
    },
    feedback: {
      total: feedbackStatistics.total,
      ratedCount: feedbackStatistics.ratedCount,
      averageRating:
        feedbackStatistics.averageRating === null
          ? null
          : Math.round(feedbackStatistics.averageRating * 10) / 10,
    },
  };
}
