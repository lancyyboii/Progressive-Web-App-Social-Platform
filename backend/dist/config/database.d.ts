import { PrismaClient } from '@prisma/client';
declare let prisma: PrismaClient;
export declare const initializeDatabase: () => Promise<PrismaClient>;
export declare const disconnectDatabase: () => Promise<void>;
export { prisma };
//# sourceMappingURL=database.d.ts.map