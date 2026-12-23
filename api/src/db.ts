import { PrismaPg } from '@prisma/adapter-pg';
import { config } from './config';
import { PrismaClient, type Prisma } from './generated/prisma/client';

export const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
export type Tx = Prisma.TransactionClient;
