"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prisma = exports.disconnectDatabase = exports.initializeDatabase = void 0;
const client_1 = require("@prisma/client");
let prisma;
const initializeDatabase = async () => {
    try {
        if (!prisma) {
            exports.prisma = prisma = new client_1.PrismaClient({
                log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
            });
            await prisma.$connect();
            console.log('📊 Database connected successfully');
        }
        return prisma;
    }
    catch (error) {
        console.error('❌ Database connection failed:', error);
        throw error;
    }
};
exports.initializeDatabase = initializeDatabase;
const disconnectDatabase = async () => {
    try {
        if (prisma) {
            await prisma.$disconnect();
            console.log('📊 Database disconnected');
        }
    }
    catch (error) {
        console.error('❌ Database disconnection failed:', error);
    }
};
exports.disconnectDatabase = disconnectDatabase;
//# sourceMappingURL=database.js.map