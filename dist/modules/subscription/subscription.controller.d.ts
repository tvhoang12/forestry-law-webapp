import { SubscriptionService } from './subscription.service';
import { UpgradeSubscriptionDto } from './dto/upgrade-subscription.dto';
export declare class SubscriptionController {
    private readonly subscriptionService;
    constructor(subscriptionService: SubscriptionService);
    getPlans(): {
        message: string;
        plans: import("./subscription.service").PLAN_CONFIG[];
    };
    getMyPlan(req: any): Promise<{
        userId: any;
        subscription: import("./subscription.service").UserSubscriptionRecord;
        usageToday: {
            used: number;
            dailyLimit: string | number;
            remaining: string | number;
        };
    }>;
    upgrade(dto: UpgradeSubscriptionDto, req: any): Promise<{
        message: string;
        subscription: import("./subscription.service").UserSubscriptionRecord;
    }>;
}
