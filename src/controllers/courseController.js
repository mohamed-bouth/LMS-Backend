import mongoose from "mongoose";
import Course from "../models/course.js";
import Enrollment from "../models/Enrollment.js";
import Feedback from "../models/Feedback.js";
import Module from "../models/module.js";
import Progress from "../models/progress.js";
import TrainerPreference from "../models/TrainerPreference.js";
import { deleteModulesWithContent } from "../services/moduleDeletionService.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

export async function getCourses(req, res, next) {
    try {
        const { category, level, keyword, sort } = req.query;

        const filter = {
            status: "published"
        };

        if (category) {
            filter.category = category;
        }

        if (level) {
            filter.level = level;
        }

        if (keyword) {
            filter.$or = [
                { title: { $regex: keyword, $options: "i" } },
                { description: { $regex: keyword, $options: "i" } },
                { category: { $regex: keyword, $options: "i" } }
            ];
        }

        const sortOptions = {
            createdAt: { createdAt: 1 },
            "-createdAt": { createdAt: -1 },
            publishedAt: { publishedAt: 1 },
            "-publishedAt": { publishedAt: -1 }
        };

        const sortOrder = sortOptions[sort] || { createdAt: -1 };

        const courses = await Course.find(filter).sort(sortOrder);

        res.status(200).json({
            success : true,
            data : {
                courses
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function getCourseById(req, res, next) {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return next(new ValidationError("Invalid course ID"));
        }

        const course = await Course.findOne({
            _id: req.params.id,
            status: "published"
        });

        if (!course) {
            return next(new NotFoundError("Course not found"));
        }

        res.status(200).json({
            success: true,
            data: {
                course
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function getCourseForManageById(req, res, next) {
    try {

        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return next(new ValidationError("Invalid course ID"));
        }

        const course = await Course.findById(req.params.id)

        if (!course) {
            return next(new NotFoundError("Course not found"));
        }

        res.status(200).json({
            success: true,
            data: {
                course
            }

        })


    } catch (error) {
        next(error)
    }
}

export async function createCourse(req, res, next) {
    try {
        console.log("authenticated user", req.user);
        const {
            title,
            description,
            objectives,
            level,
            category,
            estimatedDuration
        } = req.body

        const course = await Course.create({
            title,
            description,
            objectives,
            level,
            category,
            estimatedDuration,
            trainer: req.user.id,
            status: "draft"
        });
        res.status(201).json({
            success: true,
            message: "course created successfully",
            data: {
                course
            }
        })
    }
    catch (error) {
        next(error)
    }
}

export async function updateCourse(req, res, next) {
    try {
        const { title,
            description,
            objectives,
            level,
            category,
            estimatedDuration
        } = req.body
        const course = req.course;

        if (title !== undefined) { course.title = title };
        if (description !== undefined) { course.description = description };
        if (objectives !== undefined) course.objectives = objectives;
        if (level !== undefined) course.level = level;
        if (category !== undefined) course.category = category;
        if (estimatedDuration !== undefined) {
            course.estimatedDuration = estimatedDuration;
        }

        await course.save();
        res.status(200).json({
            success: true,
            message: "Course updated successfully",
            data: {
                course
            }
        });

    }
    catch (error) {
        next(error)
    }
}

export async function publishCourse(req, res, next) {
    try {
        const course = req.course;
        course.status = "published";
        course.publishedAt = new Date();

        await course.save();

        res.status(200).json({
            success: true,
            message: "Course published successfully",
            data: {
                course
            }
        })
    }
    catch (error) {
        next(error)
    }
}

export async function unpublishCourse(req, res, next) {
    try {
        const course = req.course;

        course.status = "draft";
        course.publishedAt = null;

        await course.save();

        res.status(200).json({
            success: true,
            message: "Course unpublished successfully",
            data: {
                course
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function archivedCourse(req, res, next) {
    try {
        const course = req.course;

        course.status = "archived";
        course.publishedAt = null;

        await course.save();

        res.status(200).json({
            success: true,
            message: "Course archived successfully",
            data: {
                course
            }
        });
    }
    catch (error) {
        next(error)
    }
}

export async function deleteCourse(req, res, next) {
    try {
        const course = req.course;
        const modules = await Module.find({ course: course._id }).select("_id");

        await Feedback.deleteMany({ course: course._id });
        await Progress.deleteMany({ course: course._id });
        await Enrollment.deleteMany({ course: course._id });
        await TrainerPreference.updateMany(
            { courses: course._id },
            { $pull: { courses: course._id } }
        );
        await deleteModulesWithContent(
            modules.map((module) => module._id),
            course._id
        );
        await course.deleteOne();

        res.status(200).json({
            success: true,
            message: "Course and all associated data deleted successfully"
        });
    } catch (error) {
        next(error);
    }
}