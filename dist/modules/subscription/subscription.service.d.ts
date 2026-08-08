import { SubscriptionPlanEnum } from './dto/upgrade-subscription.dto';
export interface UserSubscriptionRecord {
    id: number;
    userId: number;
    plan: string;
    planType: 'personal' | 'business';
    monthlyPrice: number;
    dailyQueryLimit: number;
    status: 'active' | 'expired' | 'cancelled';
    startDate: Date;
    expiresAt: Date | null;
}
export interface PLAN_CONFIG {
    plan: string;
    planType: 'personal' | 'business';
    price: number;
    dailyLimit: number;
    description: string;
}
export declare class SubscriptionService {
    private inMemorySubscriptions;
    private inMemoryDailyUsage;
    private tablesInitialized;
    static readonly PLANS: Record<string, PLAN_CONFIG>;
    constructor();
    private ensureTablesExist;
    getUserSubscription(userId: number): Promise<UserSubscriptionRecord>;
    upgradeSubscription(userId: number, plan: SubscriptionPlanEnum): Promise<{
        message: string;
        subscription: UserSubscriptionRecord;
    }>;
    getTodayUsage(userId: number): Promise<number>;
    checkAndIncrementUsage(userId: number): Promise<{
        plan: string;
        dailyLimit: number;
        usedToday: number;
        remaining: number | string;
    }>;
    private markExpired;
}
