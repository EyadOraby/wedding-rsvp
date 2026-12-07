import { prisma } from "@/lib/db";

export type AuditAction =
  | "view-replies"
  | "view-guests"
  | "export"
  | "delete-reply"
  | "update-event"
  | "delete-event"
  | "add-invite"
  | "delete-invite"
  | "delete-account";

/**
 * Records who did what to which event's data. Append-only (there is no code
 * path that edits or deletes entries), no foreign keys so entries outlive the
 * records they describe, and never the data itself: only ids and field names.
 * A failed write is logged and never blocks the host.
 */
export async function audit(entry: {
  actorId: string;
  action: AuditAction;
  eventId?: string;
  entityId?: string;
  fields?: string[];
}): Promise<void> {
  try {
    await prisma.auditEntry.create({
      data: {
        actorId: entry.actorId,
        action: entry.action,
        eventId: entry.eventId,
        entityId: entry.entityId,
        fields: entry.fields?.length ? entry.fields.join(", ") : undefined,
      },
    });
  } catch (error) {
    console.error(`Audit log write failed for ${entry.action}`, error);
  }
}
