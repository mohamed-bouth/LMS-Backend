import Module from "../models/module.js";
import { deleteModulesWithContent } from "../services/moduleDeletionService.js";

export async function getModulesByCourse(req, res, next) {
    try {
        const modules = await Module.find({
            course: req.params.courseId,
            status: "published"
        }).sort({ position: 1 });

        res.status(200).json({
            success: true,
            data: {
                modules
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function getModuleById(req, res, next) {
    try {
        const module = req.module;

        res.status(200).json({
            success: true,
            data: {
                module
            }
        });
    } catch (error) {
        next(error);
    }
}

export async function deleteModule(req, res, next) {
    try {
        await deleteModulesWithContent([req.module._id], req.course._id);

        res.status(200).json({
            success: true,
            message: "Module and associated content deleted successfully"
        });
    } catch (error) {
        next(error);
    }
}

export async function createModule(req, res, next) {
    try {
        const {
            title,
            description,
            position,
            estimatedDuration
        } = req.body;

        const module = await Module.create({
            title,
            description,
            position,
            estimatedDuration,
            status: "draft",
            course: req.course._id
        });

        res.status(201).json({
            success: true,
            message: "Module created successfully",
            data: {
                module
            }
        });
    } catch (error) {
        next(error);
    }
}
export async function updateModule(req, res, next) {
    try {
        const { title, description, position, estimatedDuration } = req.body;
        const module = req.module;

        if (title !== undefined) module.title = title;
        if (description !== undefined) module.description = description;
        if (position !== undefined) module.position = position;
        if (estimatedDuration !== undefined) {
            module.estimatedDuration = estimatedDuration;
        }

        await module.save();

        res.status(200).json({
            success: true,
            message: "Module updated successfully",
            data: {
                module
            }
        });
    } catch (error) {
        next(error);
    }
}
export async function publishModule(req, res, next) {
    try {
       const module = req.module;

        module.status = "published";

        await module.save();

        res.status(200).json({
            success: true,
            message: "Module published successfully",
            data: {
                module
            }
        });
    } catch (error) {
        next(error);
    }
}
export async function unpublishModule(req, res, next) {
    try {
        const module = req.module;
        module.status = "draft";

        await module.save();

        res.status(200).json({
            success: true,
            message: "Module unpublished successfully",
            data: {
                module
            }
        });
    } catch (error) {
        next(error);
    }
}
