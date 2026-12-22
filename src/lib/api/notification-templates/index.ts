/**
 * Notification templates (CD-54) — core-service, `admin.notification.manage`.
 */
import { apiGet, type ApiResult } from "../core";
import type { NotificationEmailSwitch, NotificationTemplateRow } from "./types";

export type { NotificationEmailSwitch, NotificationTemplateRow } from "./types";

export function getNotificationTemplates(): Promise<
  ApiResult<NotificationTemplateRow[]>
> {
  return apiGet("/admin/notification-templates");
}

export function getNotificationEmailSwitch(): Promise<
  ApiResult<NotificationEmailSwitch>
> {
  return apiGet("/admin/notification-email");
}
