import Course from "../../models/course.js";

export async function getTrainerStatistics(trainerId) {
  const statistics = await Course.aggregate([
    {
      $match: {
        trainer: new Course.base.Types.ObjectId(trainerId),
      },
    },
    {
      $lookup: {
        from: "enrollments",
        let: { courseId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: { $eq: ["$course", "$$courseId"] },
            },
          },
        ],
        as: "enrollments",
      },
    },
    {
      $lookup: {
        from: "progresses",
        localField: "_id",
        foreignField: "course",
        as: "progressRecords",
      },
    },
    {
      $addFields: {
        activeEnrollments: {
          $filter: {
            input: "$enrollments",
            as: "enrollment",
            cond: { $eq: ["$$enrollment.status", "active"] },
          },
        },
        completedEnrollments: {
          $filter: {
            input: "$enrollments",
            as: "enrollment",
            cond: { $eq: ["$$enrollment.status", "completed"] },
          },
        },
        droppedEnrollments: {
          $filter: {
            input: "$enrollments",
            as: "enrollment",
            cond: { $eq: ["$$enrollment.status", "dropped"] },
          },
        },
      },
    },
    {
      $addFields: {
        enrolledLearnersCount: {
          $add: [
            { $size: "$activeEnrollments" },
            { $size: "$completedEnrollments" },
          ],
        },
        eligibleEnrollmentIds: {
          $map: {
            input: { $concatArrays: ["$activeEnrollments", "$completedEnrollments"] },
            as: "enrollment",
            in: "$$enrollment._id",
          },
        },
      },
    },
    {
      $addFields: {
        startedProgress: {
          $filter: {
            input: "$progressRecords",
            as: "progress",
            cond: {
              $and: [
                { $gt: ["$$progress.percent", 0] },
                {
                  $in: [
                    "$$progress.enrollment",
                    "$eligibleEnrollmentIds",
                  ],
                },
              ],
            },
          },
        },
      },
    },
    {
      $addFields: {
        averageProgress: {
          $cond: [
            { $gt: [{ $size: "$startedProgress" }, 0] },
            { $round: [{ $avg: "$startedProgress.percent" }, 0] },
            0,
          ],
        },
        learnersWithProgressCount: { $size: "$startedProgress" },
        progressTotal: { $sum: "$startedProgress.percent" },
      },
    },
    {
      $project: {
        _id: 0,
        courseId: "$_id",
        courseTitle: "$title",
        enrolledLearnersCount: 1,
        totalEnrollmentsCount: { $size: "$enrollments" },
        activeLearnersCount: { $size: "$activeEnrollments" },
        completedLearnersCount: { $size: "$completedEnrollments" },
        droppedEnrollmentsCount: { $size: "$droppedEnrollments" },
        averageProgress: 1,
        learnersWithProgressCount: 1,
        progressTotal: 1,
      },
    },
    {
      $sort: { courseTitle: 1 },
    },
  ]);

  const totals = statistics.reduce(
    (result, course) => ({
      totalEnrollmentsCount: result.totalEnrollmentsCount + course.totalEnrollmentsCount,
      enrolledLearnersCount: result.enrolledLearnersCount + course.enrolledLearnersCount,
      activeLearnersCount: result.activeLearnersCount + course.activeLearnersCount,
      completedLearnersCount: result.completedLearnersCount + course.completedLearnersCount,
      droppedEnrollmentsCount: result.droppedEnrollmentsCount + course.droppedEnrollmentsCount,
      learnersWithProgressCount:
        result.learnersWithProgressCount + course.learnersWithProgressCount,
      progressTotal: result.progressTotal + course.progressTotal,
    }),
    {
      totalEnrollmentsCount: 0,
      enrolledLearnersCount: 0,
      activeLearnersCount: 0,
      completedLearnersCount: 0,
      droppedEnrollmentsCount: 0,
      learnersWithProgressCount: 0,
      progressTotal: 0,
    },
  );

  const courses = statistics.map(({ progressTotal, ...course }) => course);
  const { progressTotal, ...summaryTotals } = totals;

  return {
    coursesCount: statistics.length,
    ...summaryTotals,
    completionRate: totals.totalEnrollmentsCount
      ? Math.round((totals.completedLearnersCount / totals.totalEnrollmentsCount) * 100)
      : 0,
    averageProgress: totals.learnersWithProgressCount
      ? Math.round(progressTotal / totals.learnersWithProgressCount)
      : 0,
    courses,
  };
}