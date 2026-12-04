import { getNotificationSettings } from "@/lib/notification-preferences";
import NotificationSettings from "./NotificationSettings";

export default async function NotificationSettingsPage() {
  const settings = await getNotificationSettings();
  return <NotificationSettings initialSettings={settings} />;
}
