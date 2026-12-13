# IEEE Dibrugarh University — Events Management & Google Docs Export Portal

A full-stack Next.js (App Router) + Prisma + PostgreSQL application designed for hosting on **Vercel**. It manages IEEE Student Branch & MTT-S events, provides a full rich-text & bullet formatting editor, tracks every database update in an audit log, and exports formatted `.docx` (Word / Google Docs) and `.csv` reports.

## Features

- **Structured Event Records**: Matches the official IEEE Dibrugarh University Events format (SL, Title, Year, Date, Duration, Location, Mode, Organizer, Speakers, Formatted Description, and Multi-Photo/Flyer Gallery).
- **Rich Text & Bullet Formatting (Tiptap)**: Bold, italic, underline, strikethrough, headings (H1–H3), bullet lists, numbered lists, checklists, text alignment, text colors, highlights, blockquotes, links, undo/redo.
- **Google Docs / Word (`.docx`) & CSV Export**: Generates a complete `.docx` report with Cover Page, Summary Table, Year-wise Sections (`IEEE DIBRUGARH UNIVERSITY EVENTS <YEAR>`), rich text formatting, and embedded images—ready to open directly in Google Docs or Microsoft Word. Also includes Print/Save PDF and CSV export.
- **User Authentication & Database Audit Trail**: Tracks who created, updated, deleted, or exported records with field-level change diffs (`AuditLog`).
- **One-Click Seed Import**: Pre-loaded with all 39 IEEE Dibrugarh University events (2023–2026).

## Deploying to Vercel

1. **Create a PostgreSQL Database**: Use **Vercel Postgres**, **Neon**, or **Supabase** and copy the `DATABASE_URL`.
2. **Push to GitHub & Import in Vercel**.
3. **Set Environment Variables in Vercel**:
   - `DATABASE_URL` = your PostgreSQL connection string
   - `JWT_SECRET` = a random 32+ character secret string
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` *(recommended — 25 GB free image storage so Neon only stores text & short URLs)*
4. **Initialize Database Schema**:
   ```bash
   npx prisma db push
   ```
5. **Sign In & Import Events**:
   - Open your deployed Vercel URL, click **Sign In → Register here** to create the first Admin account, and click **Import 39 IEEE Events** (or run `npm run db:seed`).
