import { prisma } from "./prisma";
import { SessionUser } from "./auth";

export function computeEventDiff(
  oldEvent: Record<string, unknown>,
  newEvent: Record<string, unknown>
): Record<string, { from: unknown; to: unknown }> {
  const trackedFields = [
    "slNo",
    "title",
    "year",
    "dateText",
    "duration",
    "location",
    "mode",
    "organizer",
    "speakers",
    "descriptionHtml",
  ];

  const diff: Record<string, { from: unknown; to: unknown }> = {};
  for (const field of trackedFields) {
    const oldVal = oldEvent[field] ?? "";
    const newVal = newEvent[field] ?? "";
    if (String(oldVal) !== String(newVal)) {
      diff[field] = {
        from: field === "descriptionHtml" ? "(previous content)" : oldVal,
        to: field === "descriptionHtml" ? "(updated content)" : newVal,
      };
    }
  }

  const oldImgCount = Array.isArray(oldEvent.images) ? oldEvent.images.length : 0;
  const newImgCount = Array.isArray(newEvent.images) ? newEvent.images.length : 0;
  if (oldImgCount !== newImgCount) {
    diff["images"] = {
      from: `${oldImgCount} image(s)`,
      to: `${newImgCount} image(s)`,
    };
  }

  return diff;
}

export async function recordAuditLog(params: {
  action:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "EXPORT_DOCX"
    | "EXPORT_GDOCS"
    | "SEED"
    | "RESET_PASSWORD"
    | "UPDATE_USER";
  entityType?: "EVENT" | "SYSTEM" | "USER";
  entityId?: string | null;
  entityTitle?: string | null;
  user: SessionUser;
  changes?: Record<string, unknown> | null;
}) {
  return prisma.auditLog.create({
    data: {
      action: params.action,
      entityType: params.entityType ?? "EVENT",
      entityId: params.entityId ?? null,
      entityTitle: params.entityTitle ?? null,
      userId: params.user.id,
      userName: params.user.name,
      userEmail: params.user.email,
      changes: (params.changes as object) ?? undefined,
    },
  });
}
