"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const zod_1 = require("zod");
const index_1 = require("../index");
const errorHandler_1 = require("../middleware/errorHandler");
const auth_1 = require("../middleware/auth");
const router = express_1.default.Router();
const registerSchema = zod_1.z.object({
    email: zod_1.z.string().email('Invalid email format'),
    username: zod_1.z.string().min(3, 'Username must be at least 3 characters').max(20, 'Username must be less than 20 characters'),
    password: zod_1.z.string().min(6, 'Password must be at least 6 characters'),
    displayName: zod_1.z.string().optional()
});
const loginSchema = zod_1.z.object({
    email: zod_1.z.string().email('Invalid email format'),
    password: zod_1.z.string().min(1, 'Password is required')
});
const generateToken = (userId) => {
    const secret = process.env['JWT_SECRET'];
    if (!secret) {
        throw new Error('JWT_SECRET is not defined');
    }
    const token = jsonwebtoken_1.default.sign({ userId }, secret, { expiresIn: '7d' });
    return token;
};
router.post('/register', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { email, username, password, displayName } = registerSchema.parse(req.body);
    const existingUser = await index_1.prisma.user.findFirst({
        where: {
            OR: [
                { email },
                { username }
            ]
        }
    });
    if (existingUser) {
        throw (0, errorHandler_1.createError)('User with this email or username already exists', 409);
    }
    const hashedPassword = await bcryptjs_1.default.hash(password, 12);
    const user = await index_1.prisma.user.create({
        data: {
            email,
            username,
            password: hashedPassword,
            displayName: displayName || username
        },
        select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
            avatar: true,
            isVerified: true,
            createdAt: true
        }
    });
    const token = generateToken(user.id);
    res.status(201).json({
        message: 'User registered successfully',
        user,
        token
    });
}));
router.post('/login', (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await index_1.prisma.user.findUnique({
        where: { email }
    });
    if (!user) {
        throw (0, errorHandler_1.createError)('Invalid email or password', 401);
    }
    const isPasswordValid = await bcryptjs_1.default.compare(password, user.password);
    if (!isPasswordValid) {
        throw (0, errorHandler_1.createError)('Invalid email or password', 401);
    }
    await index_1.prisma.user.update({
        where: { id: user.id },
        data: {
            isOnline: true,
            lastSeen: new Date()
        }
    });
    const token = generateToken(user.id);
    const { password: _, ...userWithoutPassword } = user;
    res.json({
        message: 'Login successful',
        user: userWithoutPassword,
        token
    });
}));
router.post('/logout', auth_1.authenticateToken, (0, errorHandler_1.asyncHandler)(async (req, res) => {
    await index_1.prisma.user.update({
        where: { id: req.user.id },
        data: {
            isOnline: false,
            lastSeen: new Date()
        }
    });
    res.json({ message: 'Logout successful' });
}));
router.get('/me', auth_1.authenticateToken, (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const user = await index_1.prisma.user.findUnique({
        where: { id: req.user.id },
        select: {
            id: true,
            email: true,
            username: true,
            displayName: true,
            bio: true,
            avatar: true,
            coverImage: true,
            isVerified: true,
            isOnline: true,
            lastSeen: true,
            isPrivate: true,
            allowMessages: true,
            showOnline: true,
            createdAt: true,
            _count: {
                select: {
                    followers: true,
                    following: true,
                    posts: true
                }
            }
        }
    });
    if (!user) {
        throw (0, errorHandler_1.createError)('User not found', 404);
    }
    res.json({ user });
}));
router.post('/refresh', auth_1.authenticateToken, (0, errorHandler_1.asyncHandler)(async (req, res) => {
    const token = generateToken(req.user.id);
    res.json({ token });
}));
exports.default = router;
//# sourceMappingURL=auth.js.map