"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const zod_1 = require("zod");
const errorHandler_1 = require("../middleware/errorHandler");
const router = express_1.default.Router();
const uploadDirs = ['uploads/avatars', 'uploads/posts', 'uploads/stories', 'uploads/temp'];
uploadDirs.forEach(dir => {
    if (!fs_1.default.existsSync(dir)) {
        fs_1.default.mkdirSync(dir, { recursive: true });
    }
});
const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
const allowedTypes = [...allowedImageTypes, ...allowedVideoTypes];
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 100 * 1024 * 1024;
const storage = multer_1.default.diskStorage({
    destination: (req, _file, cb) => {
        const uploadType = req.params.type || 'temp';
        let uploadPath = 'uploads/temp';
        switch (uploadType) {
            case 'avatar':
                uploadPath = 'uploads/avatars';
                break;
            case 'post':
                uploadPath = 'uploads/posts';
                break;
            case 'story':
                uploadPath = 'uploads/stories';
                break;
            default:
                uploadPath = 'uploads/temp';
        }
        cb(null, uploadPath);
    },
    filename: (req, file, cb) => {
        const userId = req.user?.id;
        const timestamp = Date.now();
        const ext = path_1.default.extname(file.originalname);
        const filename = `${userId}_${timestamp}${ext}`;
        cb(null, filename);
    }
});
const fileFilter = (_req, file, cb) => {
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    }
    else {
        cb(new Error('Invalid file type. Only images and videos are allowed.'));
    }
};
const upload = (0, multer_1.default)({
    storage,
    fileFilter,
    limits: {
        fileSize: MAX_VIDEO_SIZE
    }
});
const uploadTypeSchema = zod_1.z.enum(['avatar', 'post', 'story']);
router.post('/:type', upload.single('file'), (0, errorHandler_1.asyncHandler)(async (req, res) => {
    uploadTypeSchema.parse(req.params.type);
    if (!req.file) {
        throw (0, errorHandler_1.createError)('No file uploaded', 400);
    }
    const file = req.file;
    const isImage = allowedImageTypes.includes(file.mimetype);
    const isVideo = allowedVideoTypes.includes(file.mimetype);
    if (isImage && file.size > MAX_IMAGE_SIZE) {
        fs_1.default.unlinkSync(file.path);
        throw (0, errorHandler_1.createError)('Image file too large. Maximum size is 10MB.', 400);
    }
    if (isVideo && file.size > MAX_VIDEO_SIZE) {
        fs_1.default.unlinkSync(file.path);
        throw (0, errorHandler_1.createError)('Video file too large. Maximum size is 100MB.', 400);
    }
    const fileUrl = `${req.protocol}://${req.get('host')}/${file.path.replace(/\\/g, '/')}`;
    res.json({
        message: 'File uploaded successfully',
        file: {
            filename: file.filename,
            originalName: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
            url: fileUrl,
            type: isImage ? 'image' : 'video'
        }
    });
}));
router.post('/multiple/:type', upload.array('files', 10), (0, errorHandler_1.asyncHandler)(async (req, res) => {
    uploadTypeSchema.parse(req.params.type);
    if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
        throw (0, errorHandler_1.createError)('No files uploaded', 400);
    }
    const files = req.files;
    const uploadedFiles = [];
    const errors = [];
    for (const file of files) {
        try {
            const isImage = allowedImageTypes.includes(file.mimetype);
            const isVideo = allowedVideoTypes.includes(file.mimetype);
            if (isImage && file.size > MAX_IMAGE_SIZE) {
                fs_1.default.unlinkSync(file.path);
                errors.push(`${file.originalname}: Image file too large. Maximum size is 10MB.`);
                continue;
            }
            if (isVideo && file.size > MAX_VIDEO_SIZE) {
                fs_1.default.unlinkSync(file.path);
                errors.push(`${file.originalname}: Video file too large. Maximum size is 100MB.`);
                continue;
            }
            const fileUrl = `${req.protocol}://${req.get('host')}/${file.path.replace(/\\/g, '/')}`;
            uploadedFiles.push({
                filename: file.filename,
                originalName: file.originalname,
                mimetype: file.mimetype,
                size: file.size,
                url: fileUrl,
                type: isImage ? 'image' : 'video'
            });
        }
        catch (error) {
            errors.push(`${file.originalname}: Upload failed`);
        }
    }
    res.json({
        message: 'Files processed',
        files: uploadedFiles,
        errors: errors.length > 0 ? errors : undefined,
        uploadedCount: uploadedFiles.length,
        errorCount: errors.length
    });
}));
router.delete('/file/:filename', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { filename } = req.params;
    const userId = req.user.id;
    if (!filename.startsWith(`${userId}_`)) {
        throw (0, errorHandler_1.createError)('Not authorized to delete this file', 403);
    }
    const possiblePaths = [
        `uploads/avatars/${filename}`,
        `uploads/posts/${filename}`,
        `uploads/stories/${filename}`,
        `uploads/temp/${filename}`
    ];
    let filePath = null;
    for (const possiblePath of possiblePaths) {
        if (fs_1.default.existsSync(possiblePath)) {
            filePath = possiblePath;
            break;
        }
    }
    if (!filePath) {
        throw (0, errorHandler_1.createError)('File not found', 404);
    }
    fs_1.default.unlinkSync(filePath);
    res.json({ message: 'File deleted successfully' });
}));
router.get('/info/:filename', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { filename } = req.params;
    const possiblePaths = [
        `uploads/avatars/${filename}`,
        `uploads/posts/${filename}`,
        `uploads/stories/${filename}`,
        `uploads/temp/${filename}`
    ];
    let filePath = null;
    let fileType = null;
    for (const possiblePath of possiblePaths) {
        if (fs_1.default.existsSync(possiblePath)) {
            filePath = possiblePath;
            fileType = possiblePath.split('/')[1];
            break;
        }
    }
    if (!filePath) {
        throw (0, errorHandler_1.createError)('File not found', 404);
    }
    const stats = fs_1.default.statSync(filePath);
    const fileUrl = `${req.protocol}://${req.get('host')}/${filePath.replace(/\\/g, '/')}`;
    res.json({
        filename,
        size: stats.size,
        uploadedAt: stats.birthtime,
        modifiedAt: stats.mtime,
        type: fileType,
        url: fileUrl
    });
}));
router.delete('/cleanup/temp', (0, errorHandler_1.asyncHandler)(async (_req, res) => {
    const tempDir = 'uploads/temp';
    const files = fs_1.default.readdirSync(tempDir);
    const now = Date.now();
    const oneDayAgo = now - (24 * 60 * 60 * 1000);
    let deletedCount = 0;
    for (const file of files) {
        const filePath = path_1.default.join(tempDir, file);
        const stats = fs_1.default.statSync(filePath);
        if (stats.birthtime.getTime() < oneDayAgo) {
            fs_1.default.unlinkSync(filePath);
            deletedCount++;
        }
    }
    res.json({
        message: 'Temporary files cleaned up',
        deletedCount
    });
}));
router.get('/stats', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const userId = req.user.id;
    const stats = {
        avatars: 0,
        posts: 0,
        stories: 0,
        temp: 0,
        totalSize: 0
    };
    const directories = ['uploads/avatars', 'uploads/posts', 'uploads/stories', 'uploads/temp'];
    for (const dir of directories) {
        if (fs_1.default.existsSync(dir)) {
            const files = fs_1.default.readdirSync(dir);
            const userFiles = files.filter(file => file.startsWith(`${userId}_`));
            const dirType = dir.split('/')[1];
            stats[dirType] = userFiles.length;
            for (const file of userFiles) {
                const filePath = path_1.default.join(dir, file);
                const fileStats = fs_1.default.statSync(filePath);
                stats.totalSize += fileStats.size;
            }
        }
    }
    res.json({
        stats,
        totalSizeMB: Math.round(stats.totalSize / (1024 * 1024) * 100) / 100
    });
}));
exports.default = router;
//# sourceMappingURL=uploads.js.map