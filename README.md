# IEEE Dibrugarh University — Events Management & Document Portal

A full-stack **Next.js 15 (App Router) + TypeScript + Tailwind CSS + Prisma + Neon PostgreSQL + Cloudinary** web application built for hosting on **Vercel**. It records IEEE Student Branch events, provides a full rich-text and bulleting editor, tracks every database change in an audit log, stores photos in Cloudinary, and exports publication-ready **Word / Google Docs (`.docx`)**, **PDF (Print)**, and **CSV** reports.

---

## Key Features

- **Structured Event Management**: Tracks `SL No`, `Title`, `Year`, `Date`, `Duration`, `Location`, `Mode` (`Online` / `Offline` / `Hybrid`), `Organizer / Chapter` (presets + custom **`Other`** option), `Speakers`, rich formatted descriptions, and multi-photo galleries.
- **Rich Text & Bulleting Editor (`Tiptap`)**: Bold, Italic, Underline, Strikethrough, Headings (`H1`–`H3`), Bullet Lists, Numbered Lists, Checklists, Text Alignment, Text Color, Highlight, Blockquotes, Horizontal Divider, Links, Undo/Redo, and Clear Formatting.
- **Smart Photo Upload & `Ctrl+V` Paste**: Copy any screenshot/flyer and press `Ctrl+V` anywhere in the editor or modal (or use **Upload Photos / Flyers**). Images are compressed in the browser (`max-width: 1000px`, JPEG `0.82`) and uploaded to **Cloudinary** so Neon only stores short URLs. Removing a photo or deleting an event automatically cleans it up from Cloudinary.
- **Word / Google Docs (`.docx`), PDF & CSV Export**:
  - **`.DOCX` Export**: Generates a complete document with Cover Page (`public/SB_logo.png`), bordered Summary Table, Year-wise Sections (`IEEE DIBRUGARH UNIVERSITY EVENTS <YEAR>`), rich text formatting, true aspect-ratio photos in clean 2-column grids (without table gridlines), and page borders—ready for Microsoft Word or Google Docs (`File → Open → Upload`).
  - **Print / Save PDF**: Clean A4 `@media print` stylesheet with full-page cover framing, repeating table headers, and borderless photos.
  - **CSV Export**: Downloads the Summary Table with metadata for Google Sheets or Excel.
- **Authentication, Forgot Password & Audit Log**:
  - Role-based accounts (`ADMIN`, `EDITOR`, `VIEWER`) using `bcryptjs` password hashing and HS256 JWT HTTP-only cookies (`jose`). The first registered user becomes `ADMIN`; all subsequent new accounts default to `VIEWER` (read-only) until an `ADMIN` promotes them to `EDITOR` or `ADMIN` in the Team panel.
  - **Forgot Password**: Self-service email reset via **Gmail + Google App Password** (`SMTP_USER` & `SMTP_PASS`) or Resend, plus an **Admin Team & Password Reset** panel to generate 20-minute single-use reset links or set passwords directly.
  - **Database Audit Trail (`AuditLog`)**: Records every `CREATE`, `UPDATE`, `DELETE`, `EXPORT_DOCX`, `EXPORT_GDOCS`, `RESET_PASSWORD`, and `UPDATE_USER` action with user identity, timestamp, and field-level diffs.

---

## Environment Variables & Keys Reference

Configure these in `.env` (for local dev) and **Vercel → Project → Settings → Environment Variables**:

| Key | Requirement | Purpose & Notes |
|---|---|---|
| `DATABASE_URL` | **Required** | Neon / Vercel Postgres / Supabase connection string (`postgresql://...`) used by Prisma. |
| `JWT_SECRET` | **Required** (Prod) | Random 32+ character secret used by `jose` to sign `ieee_events_session` cookies and 20-minute password reset tokens. |
| `CLOUDINARY_CLOUD_NAME` | **Recommended** | Cloudinary Product Environment cloud name (25 GB free tier). *(Also accepts `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`.)* |
| `CLOUDINARY_API_KEY` | **Recommended** | **15-digit numeric** REST API Key from Cloudinary Console → Settings → API Keys *(avoid Vercel Marketplace `mcp_client_...` keys)*. |
| `CLOUDINARY_API_SECRET` | **Recommended** | API Secret matching the numeric API Key (used for SHA-1 signed uploads & deletes). *(Alternatively `CLOUDINARY_URL=cloudinary://key:secret@cloud_name`.)* |
| `SMTP_USER` | Optional | Your Gmail address (e.g. `mttsbcdibrugarh@gmail.com`) used to send **Forgot Password** reset emails via `nodemailer`. |
| `SMTP_PASS` | Optional | 16-character **Google App Password** (from Google Account → Security → 2-Step Verification → App passwords). |
| `EMAIL_FROM` | Optional | Custom sender display (defaults to `IEEE Dibrugarh University Portal <SMTP_USER>`). |
| `RESEND_API_KEY` | Optional | Alternative email API key if using Resend instead of Gmail SMTP. |
| `NEXT_PUBLIC_APP_URL` | Optional | Base app URL (e.g. `https://ieee-events-portal.vercel.app`) used when building password reset links. |
| `GOOGLE_CLIENT_ID` | Optional | Google OAuth client ID for direct Google Drive/Docs API export (`/api/export/gdocs`). |
| `GOOGLE_CLIENT_SECRET` | Optional | Google OAuth client secret for direct Google Drive/Docs API export. |

---

## Architecture & Key Code Files

### Database (`prisma/schema.prisma`)
- **`User`**: `id`, `name`, `email`, `passwordHash`, `role` (`ADMIN` | `EDITOR` | `VIEWER`), relations to events and audit logs.
- **`Event`**: `id`, `slNo`, `title`, `year`, `dateText`, `duration`, `location`, `mode`, `organizer`, `speakers`, `descriptionHtml`, `images` (JSON array `{ id, url, caption?, publicId? }`), `createdById`, `updatedById`.
- **`AuditLog`**: `id`, `action`, `entityType`, `entityId`, `entityTitle`, `userId`, `userName`, `userEmail`, `changes` (JSON diff), `createdAt`.

### Core Libraries (`src/lib/`)
- **`src/lib/prisma.ts`**: Singleton `PrismaClient` instance safe for serverless/dev hot reloads.
- **`src/lib/auth.ts`**:
  - `signSessionToken` / `verifySessionToken` / `getSessionUser`: 7-day HTTP-only JWT cookie authentication.
  - `signPasswordResetToken` / `verifyPasswordResetToken`: 20-minute **single-use** reset tokens signed with `JWT_SECRET + passwordHash` tail (automatically invalidated once password changes).
- **`src/lib/audit.ts`**: `computeEventDiff` (computes field-by-field `{ from, to }` changes) and `recordAuditLog`.
- **`src/lib/cloudinary.ts`**: `uploadToCloudinary` and `deleteFromCloudinary` using SHA-1 signatures and `URLSearchParams` (zero extra SDK dependencies).
- **`src/lib/docx-generator.ts`**: `generateIeeeEventsDocx` — embeds `public/SB_logo.png`, parses Tiptap HTML via `cheerio` (`htmlToDocxParagraphs`), preserves true photo aspect ratios (`readImageDimensions` + `fitDimensions`), and renders 2-column side-by-side photos without table gridlines.

### API Routes (`src/app/api/`)
- **Auth**: `/api/auth/login`, `/api/auth/register`, `/api/auth/logout`, `/api/auth/me`, `/api/auth/forgot-password`, `/api/auth/reset-password`
- **Admin**: `/api/admin/users` (`GET` members, `PATCH` change role / generate 20-min reset link / set password)
- **Events**: `/api/events` (`GET`, `POST`), `/api/events/[id]` (`GET`, `PATCH`, `DELETE` with Cloudinary cleanup)
- **Uploads**: `/api/upload` (`POST` upload to Cloudinary or inline fallback, `DELETE` destroy asset)
- **Audit & Export**: `/api/audit` (`GET`), `/api/export/docx` (`GET`), `/api/export/csv` (`GET`), `/api/export/gdocs` (`POST`)

### UI Components (`src/components/` & `src/app/`)
- **`src/app/page.tsx`**: Main dashboard, stats cards, search/year/mode filters, tabs (`Events Records`, `Document / Google Doc Preview`, `Audit Log`), and `?resetToken=` handler.
- **`src/components/EventModal.tsx`**: Event form, custom `"Other"` organizer input, browser image compression, and `Ctrl+V` paste handler.
- **`src/components/RichTextEditor.tsx`**: Tiptap rich-text toolbar + `handlePaste` image interception (`stopPropagation` prevents duplicate paste).
- **`src/components/ReportPreview.tsx`** & **`src/app/globals.css`**: Live document preview and A4 `@media print` rules.
- **`src/components/AuthModal.tsx`** & **`src/components/UsersModal.tsx`**: Sign in, registration, forgot/reset password, and Admin team management.
- **`src/components/AuditLogView.tsx`**: Filterable activity log with field diff viewer.

---

## Quick Start & Vercel Deployment

1. **Create a PostgreSQL Database** (e.g., **Neon**, **Vercel Postgres**, or **Supabase**) and copy `DATABASE_URL`.
2. **Create a Cloudinary Account** (25 GB free) and copy your Cloud Name, numeric API Key, and API Secret.
3. **Add Environment Variables in Vercel** (`DATABASE_URL`, `JWT_SECRET`, and `CLOUDINARY_*`).
4. **Build & Deploy**:
   - `package.json` runs `"build": "prisma generate && prisma db push && next build"`, so Vercel automatically generates the Prisma client and pushes `prisma/schema.prisma` tables to your database during deployment.
   - Push to GitHub:
     ```powershell
     git add .
     git commit -m "Deploy IEEE Events Portal"
     git push
     ```
5. **First Login**:
   - Open your live Vercel URL, click **Sign In → Register here** to create your first account (automatically assigned `ADMIN`), and start recording events.
