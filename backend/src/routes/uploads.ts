import express, { Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { z } from 'zod';
import { asyncHandler, createError } from '../middleware/errorHandler';
import { AuthenticatedRequest } from '../middleware/auth';

const router = express.Router();

// Ensure upload directories exist
const uploadDirs = ['uploads/avatars', 'uploads/posts', 'uploads/stories', 'uploads/temp'];
uploadDirs.forEach(dir => {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
});

// File type validation
const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const allowedVideoTypes = ['video/mp4', 'video/webm', 'video/quicktime'];
const allowedTypes = [...allowedImageTypes, ...allowedVideoTypes];

// File size limits (in bytes)
const MAX_IMAGE_SIZE = 10 * 1024 * 1024; // 10MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024; // 100MB

// Multer configuration
const storage = multer.diskStorage({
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
    const userId = (req as AuthenticatedRequest).user?.id;
    const timestamp = Date.now();
    const ext = path.extname(file.originalname);
    const filename = `${userId}_${timestamp}${ext}`;
    cb(null, filename);
  }
});

const fileFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images and videos are allowed.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_VIDEO_SIZE // Use the larger limit, we'll check specific limits in the route
  }
});

// Validation schemas
const uploadTypeSchema = z.enum(['avatar', 'post', 'story']);

// Upload single file
router.post('/:type', upload.single('file'), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  // Validate upload type
  uploadTypeSchema.parse(req.params.type);
  
  if (!req.file) {
    throw createError('No file uploaded', 400);
  }

  const file = req.file;
  
  // Check file size based on type
  const isImage = allowedImageTypes.includes(file.mimetype);
  const isVideo = allowedVideoTypes.includes(file.mimetype);
  
  if (isImage && file.size > MAX_IMAGE_SIZE) {
    // Delete the uploaded file
    fs.unlinkSync(file.path);
    throw createError('Image file too large. Maximum size is 10MB.', 400);
  }
  
  if (isVideo && file.size > MAX_VIDEO_SIZE) {
    // Delete the uploaded file
    fs.unlinkSync(file.path);
    throw createError('Video file too large. Maximum size is 100MB.', 400);
  }

  // Generate file URL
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

// Upload multiple files (for posts with multiple media)
router.post('/multiple/:type', upload.array('files', 10), asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  // Validate upload type
  uploadTypeSchema.parse(req.params.type);
  
  if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
    throw createError('No files uploaded', 400);
  }

  const files = req.files as Express.Multer.File[];
  const uploadedFiles = [];
  const errors = [];

  for (const file of files) {
    try {
      // Check file size based on type
      const isImage = allowedImageTypes.includes(file.mimetype);
      const isVideo = allowedVideoTypes.includes(file.mimetype);
      
      if (isImage && file.size > MAX_IMAGE_SIZE) {
        fs.unlinkSync(file.path);
        errors.push(`${file.originalname}: Image file too large. Maximum size is 10MB.`);
        continue;
      }
      
      if (isVideo && file.size > MAX_VIDEO_SIZE) {
        fs.unlinkSync(file.path);
        errors.push(`${file.originalname}: Video file too large. Maximum size is 100MB.`);
        continue;
      }

      // Generate file URL
      const fileUrl = `${req.protocol}://${req.get('host')}/${file.path.replace(/\\/g, '/')}`;
      
      uploadedFiles.push({
        filename: file.filename,
        originalName: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        url: fileUrl,
        type: isImage ? 'image' : 'video'
      });
    } catch (error) {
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

// Delete uploaded file
router.delete('/file/:filename', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { filename } = req.params;
  const userId = req.user!.id;
  
  // Security check: ensure the file belongs to the current user
  if (!filename.startsWith(`${userId}_`)) {
    throw createError('Not authorized to delete this file', 403);
  }

  // Find the file in any of the upload directories
  const possiblePaths = [
    `uploads/avatars/${filename}`,
    `uploads/posts/${filename}`,
    `uploads/stories/${filename}`,
    `uploads/temp/${filename}`
  ];

  let filePath = null;
  for (const possiblePath of possiblePaths) {
    if (fs.existsSync(possiblePath)) {
      filePath = possiblePath;
      break;
    }
  }

  if (!filePath) {
    throw createError('File not found', 404);
  }

  // Delete the file
  fs.unlinkSync(filePath);

  res.json({ message: 'File deleted successfully' });
}));

// Get file info
router.get('/info/:filename', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const { filename } = req.params;
  
  // Find the file in any of the upload directories
  const possiblePaths = [
    `uploads/avatars/${filename}`,
    `uploads/posts/${filename}`,
    `uploads/stories/${filename}`,
    `uploads/temp/${filename}`
  ];

  let filePath = null;
  let fileType = null;
  
  for (const possiblePath of possiblePaths) {
    if (fs.existsSync(possiblePath)) {
      filePath = possiblePath;
      fileType = possiblePath.split('/')[1]; // Extract directory name
      break;
    }
  }

  if (!filePath) {
    throw createError('File not found', 404);
  }

  const stats = fs.statSync(filePath);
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

// Clean up temporary files (older than 24 hours)
router.delete('/cleanup/temp', asyncHandler(async (_req: AuthenticatedRequest, res: Response) => {
  const tempDir = 'uploads/temp';
  const files = fs.readdirSync(tempDir);
  const now = Date.now();
  const oneDayAgo = now - (24 * 60 * 60 * 1000); // 24 hours in milliseconds
  
  let deletedCount = 0;

  for (const file of files) {
    const filePath = path.join(tempDir, file);
    const stats = fs.statSync(filePath);
    
    if (stats.birthtime.getTime() < oneDayAgo) {
      fs.unlinkSync(filePath);
      deletedCount++;
    }
  }

  res.json({
    message: 'Temporary files cleaned up',
    deletedCount
  });
}));

// Get upload statistics
router.get('/stats', asyncHandler(async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  
  const stats = {
    avatars: 0,
    posts: 0,
    stories: 0,
    temp: 0,
    totalSize: 0
  };

  const directories = ['uploads/avatars', 'uploads/posts', 'uploads/stories', 'uploads/temp'];
  
  for (const dir of directories) {
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);
      const userFiles = files.filter(file => file.startsWith(`${userId}_`));
      
      const dirType = dir.split('/')[1] as keyof typeof stats;
      stats[dirType] = userFiles.length;
      
      // Calculate total size for user's files
      for (const file of userFiles) {
        const filePath = path.join(dir, file);
        const fileStats = fs.statSync(filePath);
        stats.totalSize += fileStats.size;
      }
    }
  }

  res.json({
    stats,
    totalSizeMB: Math.round(stats.totalSize / (1024 * 1024) * 100) / 100
  });
}));

export default router;