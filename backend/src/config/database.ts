import { PrismaClient } from '@prisma/client';

let prisma: PrismaClient;

export const initializeDatabase = async (): Promise<PrismaClient> => {
  try {
    if (!prisma) {
      prisma = new PrismaClient({
        log: process.env.NODE_ENV === 'development' ? ['query', 'info', 'warn', 'error'] : ['error'],
      });
      
      await prisma.$connect();
      console.log('📊 Database connected successfully');
    }
    
    return prisma;
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  try {
    if (prisma) {
      await prisma.$disconnect();
      console.log('📊 Database disconnected');
    }
  } catch (error) {
    console.error('❌ Database disconnection failed:', error);
  }
};

export { prisma };