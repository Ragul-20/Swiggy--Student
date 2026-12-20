import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import mongoose from 'mongoose';
import { connectMongoIfConfigured, isMongoConnected } from './db.ts';
import {
  AuditLogModel,
  BudgetExpenseModel,
  CampaignModel,
  CampusModel,
  CommunityPollModel,
  CommunityPostModel,
  CouponModel,
  CravingModel,
  DemandPoolModel,
  FoodDropModel,
  MenuItemModel,
  NotificationModel,
  OrderModel,
  PaymentModel,
  RestaurantModel,
  RewardLedgerModel,
  SupportTicketModel,
  UserModel,
} from './models.ts';
import { getLocalStoreSnapshot } from './storeService.ts';

dotenv.config();

async function runBackup(): Promise<void> {
  const connected = await connectMongoIfConfigured();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = path.resolve(import.meta.dirname, '..', '..', 'backups');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, `db-backup-${stamp}.json`);

  if (connected && isMongoConnected()) {
    const [
      campuses,
      users,
      restaurants,
      menuItems,
      cravings,
      demandPools,
      foodDrops,
      orders,
      payments,
      coupons,
      rewardLedger,
      budgetExpenses,
      communityPosts,
      communityPolls,
      notifications,
      campaigns,
      supportTickets,
      auditLogs,
    ] = await Promise.all([
      CampusModel.find().lean(),
      UserModel.find().select('-passwordHash').lean(),
      RestaurantModel.find().lean(),
      MenuItemModel.find().lean(),
      CravingModel.find().lean(),
      DemandPoolModel.find().lean(),
      FoodDropModel.find().lean(),
      OrderModel.find().lean(),
      PaymentModel.find().lean(),
      CouponModel.find().lean(),
      RewardLedgerModel.find().lean(),
      BudgetExpenseModel.find().lean(),
      CommunityPostModel.find().lean(),
      CommunityPollModel.find().lean(),
      NotificationModel.find().lean(),
      CampaignModel.find().lean(),
      SupportTicketModel.find().lean(),
      AuditLogModel.find().lean(),
    ]);

    const payload = {
      source: 'MONGODB',
      createdAt: new Date().toISOString(),
      collections: {
        campuses,
        users,
        restaurants,
        menuItems,
        cravings,
        demandPools,
        foodDrops,
        orders,
        payments,
        coupons,
        rewardLedger,
        budgetExpenses,
        communityPosts,
        communityPolls,
        notifications,
        campaigns,
        supportTickets,
        auditLogs,
      },
    };
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2), 'utf8');
    await mongoose.disconnect();
    console.log(`MongoDB backup exported cleanly to ${outPath}`);
    return;
  }

  const snapshot = getLocalStoreSnapshot();
  fs.writeFileSync(
    outPath,
    JSON.stringify(
      {
        source: 'PERSISTENT_LOCAL_DEMO_SNAPSHOT',
        createdAt: new Date().toISOString(),
        collections: snapshot,
      },
      null,
      2
    ),
    'utf8'
  );
  console.log(`MONGODB_URI not configured; local demo snapshot exported to ${outPath}`);
}

void runBackup().catch((err) => {
  console.error('Database backup failed:', err);
  process.exit(1);
});

