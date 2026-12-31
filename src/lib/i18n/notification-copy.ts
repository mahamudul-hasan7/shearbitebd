type Translate = (source: string, ...values: unknown[]) => string;
/** Only authored notification templates are translated. Plain messages are user content. */
export function notificationMessage(tx: Translate, notification: { title: string; message: string }) {
  if (["Food batch expiring soon", "Distribution recorded", "Donation claimed", "Account approved", "Account review required"].includes(notification.title)) return tx(notification.message);
  return notification.message;
}
