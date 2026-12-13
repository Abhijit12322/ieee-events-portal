export interface EventImage {
  id: string;
  url: string;
  caption?: string;
  publicId?: string;
}

export interface EventRecord {
  id: string;
  slNo: number;
  title: string;
  year: number;
  dateText: string;
  eventDate?: string | null;
  duration?: string | null;
  location?: string | null;
  mode: string;
  organizer: string;
  speakers?: string | null;
  descriptionHtml: string;
  images: EventImage[];
  createdById?: string | null;
  createdBy?: { id: string; name: string; email: string } | null;
  updatedById?: string | null;
  updatedBy?: { id: string; name: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  entityTitle?: string | null;
  userId: string;
  userName: string;
  userEmail: string;
  changes?: Record<string, unknown> | null;
  createdAt: string;
}
