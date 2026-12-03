import { rm } from "node:fs/promises";
import path from "node:path";
import Module from "../models/module.js";
import Progress from "../models/progress.js";
import Quiz from "../models/quiz.js";
import QuizAttempt from "../models/quizAttempt.js";
import Resource from "../models/resource.js";

export async function deleteModulesWithContent(moduleIds, courseId) {
    if (moduleIds.length === 0) {
        return;
    }

    const resources = await Resource.find({
        module: { $in: moduleIds }
    }).select("_id file.path");
    const resourceIds = new Set(resources.map((resource) => resource._id.toString()));
    const moduleIdSet = new Set(moduleIds.map((moduleId) => moduleId.toString()));
    const remainingModuleCount = await Module.countDocuments({
        course: courseId,
        _id: { $nin: moduleIds }
    });
    const progressRecords = await Progress.find({ course: courseId });

    for (const progress of progressRecords) {
        progress.completedResources = progress.completedResources.filter(
            (resourceId) => !resourceIds.has(resourceId.toString())
        );
        progress.completedModules = progress.completedModules.filter(
            (completedModuleId) => !moduleIdSet.has(completedModuleId.toString())
        );
        progress.percent = remainingModuleCount === 0
            ? 0
            : Math.round((progress.completedModules.length / remainingModuleCount) * 100);
        await progress.save();
    }

    const uploadsDirectory = path.resolve("uploads");
    for (const resource of resources) {
        if (!resource.file?.path) {
            continue;
        }

        const filePath = path.resolve(resource.file.path);
        const relativePath = path.relative(uploadsDirectory, filePath);
        if (!relativePath || relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
            throw new Error("Resource file path is outside the uploads directory");
        }

        await rm(filePath, { force: true });
    }

    const quizzes = await Quiz.find({ module: { $in: moduleIds } }).select("_id");
    const quizIds = quizzes.map((quiz) => quiz._id);

    if (quizIds.length > 0) {
        await QuizAttempt.deleteMany({ quiz: { $in: quizIds } });
    }

    await Quiz.deleteMany({ module: { $in: moduleIds } });
    await Resource.deleteMany({ module: { $in: moduleIds } });
    await Module.deleteMany({ _id: { $in: moduleIds } });
}
