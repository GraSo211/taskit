import { requireCurrentUser } from "@/lib/dal";
import { getNotificationSettings } from "@/lib/notification-preferences";
import NotificationSettings from "./NotificationSettings";

export default async function NotificationSettingsPage() {
  const settings = await getNotificationSettings();
  const user = await requireCurrentUser();
  return <NotificationSettings userName={user.name} initialSettings={settings} />;
}
