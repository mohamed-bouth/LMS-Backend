import request from "supertest";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import app from "../src/app.js";
import User from "../src/models/User.js";
import Course from "../src/models/course.js";
import Enrollment from "../src/models/Enrollment.js";
import Progress from "../src/models/progress.js";
import Feedback from "../src/models/Feedback.js";

const TEST_URI =
  process.env.MONGO_URI_TEST ||
  "mongodb://127.0.0.1:27017/lms_test";

let adminToken;
let trainerToken;

async function createUser(role, email, accountStatus = "active") {
  const user = await User.create({
    name: `${role} statistics test`,
    email,
    password: "StatisticsTest123!",
    role,
    accountStatus,
  });

  return {
    user,
    token: jwt.sign({ id: user._id, role }, process.env.JWT_SECRET, {
      expiresIn: "1h",
    }),
  };
}

beforeAll(async () => {
  process.env.JWT_SECRET ??= "test-secret";
  await mongoose.connect(TEST_URI, {
    dbName: `lms_statistics_test_${Date.now()}`,
  });

  const [admin, trainer, activeLearner, completedLearner, droppedLearner, suspendedLearner] =
    await Promise.all([
      createUser("admin", "admin@statistics.test"),
      createUser("trainer", "trainer@statistics.test"),
      createUser("learner", "active@statistics.test"),
      createUser("learner", "completed@statistics.test"),
      createUser("learner", "dropped@statistics.test"),
      createUser("learner", "suspended@statistics.test", "suspended"),
    ]);

  adminToken = admin.token;
  trainerToken = trainer.token;

  const [draftCourse, publishedCourse] = await Course.create([
    {
      title: "Draft statistics course",
      description: "Test course",
      objectives: ["Test"],
      level: "beginner",
      category: "Test",
      estimatedDuration: 1,
      status: "draft",
      trainer: trainer.user._id,
    },
    {
      title: "Published statistics course",
      description: "Test course",
      objectives: ["Test"],
      level: "beginner",
      category: "Test",
      estimatedDuration: 1,
      status: "published",
      trainer: trainer.user._id,
    },
  ]);

  const [activeEnrollment, completedEnrollment, droppedEnrollment] =
    await Enrollment.create([
      {
        learner: activeLearner.user._id,
        course: publishedCourse._id,
        status: "active",
      },
      {
        learner: completedLearner.user._id,
        course: publishedCourse._id,
        status: "completed",
      },
      {
        learner: droppedLearner.user._id,
        course: draftCourse._id,
        status: "dropped",
      },
    ]);

  const [activeProgress, completedProgress, droppedProgress] = await Progress.create([
    {
      enrollment: activeEnrollment._id,
      learner: activeLearner.user._id,
      course: publishedCourse._id,
      percent: 40,
    },
    {
      enrollment: completedEnrollment._id,
      learner: completedLearner.user._id,
      course: publishedCourse._id,
      percent: 80,
    },
    {
      enrollment: droppedEnrollment._id,
      learner: droppedLearner.user._id,
      course: draftCourse._id,
      percent: 100,
    },
  ]);

  await Feedback.create([
    {
      trainer: trainer.user._id,
      learner: activeLearner.user._id,
      course: publishedCourse._id,
      progress: activeProgress._id,
      message: "Useful course",
      rating: 4,
    },
    {
      trainer: trainer.user._id,
      learner: completedLearner.user._id,
      course: publishedCourse._id,
      progress: completedProgress._id,
      message: "Great course",
      rating: 5,
    },
  ]);
});

afterAll(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
  }
});

describe("GET /api/admin/statistics", () => {
  it("is admin-only and returns LMS statistics", async () => {
    const unauthenticatedResponse = await request(app).get(
      "/api/admin/statistics",
    );
    expect(unauthenticatedResponse.status).toBe(401);

    const trainerResponse = await request(app)
      .get("/api/admin/statistics")
      .set("Authorization", `Bearer ${trainerToken}`);
    expect(trainerResponse.status).toBe(403);

    const response = await request(app)
      .get("/api/admin/statistics")
      .set("Authorization", `Bearer ${adminToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        users: {
          total: 6,
          active: 5,
          suspended: 1,
          byRole: { learner: 4, trainer: 1, admin: 1 },
        },
        courses: {
          total: 2,
          byStatus: { draft: 1, published: 1, archived: 0 },
        },
        enrollments: {
          total: 3,
          byStatus: { active: 1, completed: 1, dropped: 1 },
          completionRate: 33,
        },
        learning: { averageProgress: 60 },
        feedback: { total: 2, ratedCount: 2, averageRating: 4.5 },
      },
    });
  });
});
