declare const router: import("express-serve-static-core").Router;
export declare function sendPushNotification(userId: string, notification: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    image?: string;
    tag?: string;
    data?: Record<string, any>;
    actions?: Array<{
        action: string;
        title: string;
        icon?: string;
    }>;
    requireInteraction?: boolean;
    silent?: boolean;
}): Promise<({
    endpoint: string;
    success: boolean;
    error?: never;
} | {
    endpoint: string;
    success: boolean;
    error: any;
})[]>;
export declare function sendPushNotificationToUsers(userIds: string[], notification: {
    title: string;
    body: string;
    icon?: string;
    badge?: string;
    image?: string;
    tag?: string;
    data?: Record<string, any>;
    actions?: Array<{
        action: string;
        title: string;
        icon?: string;
    }>;
    requireInteraction?: boolean;
    silent?: boolean;
}): Promise<{
    userId: string;
    results: ({
        endpoint: string;
        success: boolean;
        error?: never;
    } | {
        endpoint: string;
        success: boolean;
        error: any;
    })[];
}[]>;
export default router;
//# sourceMappingURL=push.d.ts.map