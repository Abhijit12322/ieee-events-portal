import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  WidthType,
} from "docx";
import fs from "fs/promises";
import path from "path";
import * as cheerio from "cheerio";
import type { AnyNode } from "domhandler";
import { EventImage } from "./types";

export interface ExportableEvent {
  id: string;
  slNo: number;
  title: string;
  year: number;
  dateText: string;
  duration?: string | null;
  location?: string | null;
  mode: string;
  organizer: string;
  speakers?: string | null;
  descriptionHtml: string;
  images: EventImage[];
}

interface TextStyleState {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
}

function extractTextRuns(
  $: cheerio.CheerioAPI,
  node: AnyNode,
  style: TextStyleState = {}
): TextRun[] {
  if (node.type === "text") {
    const text = (node as unknown as { data: string }).data;
    if (!text) return [];
    return [
      new TextRun({
        text,
        bold: style.bold,
        italics: style.italics,
        underline: style.underline ? { type: UnderlineType.SINGLE } : undefined,
        strike: style.strike,
        color: style.color,
        font: "Calibri",
        size: 22, // 11pt
      }),
    ];
  }

  if (node.type !== "tag") return [];
  const el = $(node);
  const tag = (node as unknown as { tagName: string }).tagName.toLowerCase();

  if (tag === "br") {
    return [new TextRun({ break: 1 })];
  }

  const nextStyle: TextStyleState = { ...style };
  if (tag === "strong" || tag === "b") nextStyle.bold = true;
  if (tag === "em" || tag === "i") nextStyle.italics = true;
  if (tag === "u") nextStyle.underline = true;
  if (tag === "s" || tag === "del") nextStyle.strike = true;

  const styleAttr = el.attr("style") || "";
  const colorMatch = styleAttr.match(/color:\s*#([0-9a-fA-F]{6})/);
  if (colorMatch) {
    nextStyle.color = colorMatch[1];
  }

  const runs: TextRun[] = [];
  el.contents().each((_, child) => {
    runs.push(...extractTextRuns($, child, nextStyle));
  });
  return runs;
}

function getAlignment(styleAttr?: string) {
  if (!styleAttr) return AlignmentType.LEFT;
  if (styleAttr.includes("text-align: center")) return AlignmentType.CENTER;
  if (styleAttr.includes("text-align: right")) return AlignmentType.RIGHT;
  if (styleAttr.includes("text-align: justify")) return AlignmentType.JUSTIFIED;
  return AlignmentType.LEFT;
}

function htmlToDocxParagraphs(html: string): Paragraph[] {
  if (!html || !html.trim()) return [];
  const $ = cheerio.load(`<div id="root">${html}</div>`);
  const paragraphs: Paragraph[] = [];

  $("#root")
    .children()
    .each((_, el) => {
      const tag = (el as unknown as { tagName: string }).tagName?.toLowerCase();
      const $el = $(el);
      const alignment = getAlignment($el.attr("style"));

      if (tag === "p" || tag === "div") {
        const runs = extractTextRuns($, el);
        paragraphs.push(
          new Paragraph({
            alignment,
            spacing: { after: 120 },
            children: runs.length ? runs : [new TextRun("")],
          })
        );
      } else if (tag === "h1" || tag === "h2" || tag === "h3") {
        const runs = extractTextRuns($, el, { bold: true });
        paragraphs.push(
          new Paragraph({
            alignment,
            heading:
              tag === "h1"
                ? HeadingLevel.HEADING_2
                : tag === "h2"
                ? HeadingLevel.HEADING_3
                : HeadingLevel.HEADING_4,
            spacing: { before: 140, after: 100 },
            children: runs,
          })
        );
      } else if (tag === "ul") {
        $el.find("li").each((__, li) => {
          const runs = extractTextRuns($, li);
          paragraphs.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 80 },
              children: runs,
            })
          );
        });
      } else if (tag === "ol") {
        $el.find("li").each((__, li) => {
          const runs = extractTextRuns($, li);
          paragraphs.push(
            new Paragraph({
              numbering: { reference: "ieee-ordered-list", level: 0 },
              spacing: { after: 80 },
              children: runs,
            })
          );
        });
      } else if (tag === "blockquote") {
        const runs = extractTextRuns($, el, { italics: true, color: "475569" });
        paragraphs.push(
          new Paragraph({
            indent: { left: 480 },
            spacing: { before: 80, after: 120 },
            children: runs,
          })
        );
      } else {
        const runs = extractTextRuns($, el);
        if (runs.length) {
          paragraphs.push(
            new Paragraph({
              spacing: { after: 100 },
              children: runs,
            })
          );
        }
      }
    });

  return paragraphs;
}

async function resolveImageBuffer(
  url: string
): Promise<{ data: Buffer; type: "png" | "jpg" | "gif" } | null> {
  try {
    if (url.startsWith("data:image/")) {
      const match = url.match(/^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/i);
      if (!match) return null;
      const ext = match[1].toLowerCase();
      const type = ext === "png" ? "png" : ext === "gif" ? "gif" : "jpg";
      return {
        data: Buffer.from(match[2], "base64"),
        type,
      };
    }

    if (url.startsWith("http://") || url.startsWith("https://")) {
      const res = await fetch(url);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      const ct = res.headers.get("content-type") || "";
      const type = ct.includes("png")
        ? "png"
        : ct.includes("gif")
        ? "gif"
        : "jpg";
      return { data: Buffer.from(arr), type };
    }

    return null;
  } catch {
    return null;
  }
}

export async function generateIeeeEventsDocx(
  events: ExportableEvent[],
  options?: { title?: string; subtitle?: string }
): Promise<Buffer> {
  const sorted = [...events].sort((a, b) =>
    a.year !== b.year ? a.year - b.year : a.slNo - b.slNo
  );

  const years = Array.from(new Set(sorted.map((e) => e.year))).sort();
  const minYear = years[0] ?? new Date().getFullYear();
  const maxYear = years[years.length - 1] ?? minYear;
  const yearRange = minYear === maxYear ? `${minYear}` : `${minYear}-${maxYear}`;

  const docTitle = options?.title || "IEEE Events Lists";
  const docSubtitle = options?.subtitle || `From ${yearRange}`;

  let sbLogoBuffer: Buffer | null = null;
  for (const candidate of [
    path.join(process.cwd(), "public", "SB_logo.png"),
    path.join(process.cwd(), "SB_logo.png"),
  ]) {
    try {
      sbLogoBuffer = await fs.readFile(candidate);
      break;
    } catch {
      // try next path
    }
  }

  // 1. Cover Page
  const coverChildren: Paragraph[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 120 },
      children: sbLogoBuffer
        ? [
            new ImageRun({
              data: sbLogoBuffer,
              type: "png",
              transformation: {
                width: 340,
                height: 65,
              },
            }),
          ]
        : [
            new TextRun({
              text: "IEEE DIBRUGARH UNIVERSITY STUDENT BRANCH",
              bold: true,
              size: 24,
              color: "00629B",
              font: "Calibri",
            }),
          ],
    }),
    new Paragraph({
      spacing: { before: 2400, after: 240 },
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: docTitle,
          bold: true,
          size: 72, // 36pt
          color: "0F172A",
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 600 },
      children: [
        new TextRun({
          text: docSubtitle,
          size: 36, // 18pt
          color: "334155",
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: `Total Recorded Events: ${sorted.length}`,
          size: 22,
          color: "64748B",
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({ children: [new PageBreak()] }),
  ];

  // 2. Summary Table
  const tableBorder = {
    style: BorderStyle.SINGLE,
    size: 6,
    color: "0F172A",
  };
  const cellBorders = {
    top: tableBorder,
    bottom: tableBorder,
    left: tableBorder,
    right: tableBorder,
  };

  const headerCell = (text: string, widthPct: number) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: { fill: "E6F3FA" },
      borders: cellBorders,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 80, after: 80 },
          children: [
            new TextRun({
              text,
              bold: true,
              size: 22,
              color: "003B5C",
              font: "Calibri",
            }),
          ],
        }),
      ],
    });

  const bodyCell = (
    text: string,
    widthPct: number,
    align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.CENTER
  ) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      borders: cellBorders,
      children: [
        new Paragraph({
          alignment: align,
          spacing: { before: 60, after: 60 },
          children: [
            new TextRun({
              text: text || "-",
              size: 20,
              font: "Calibri",
            }),
          ],
        }),
      ],
    });

  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          headerCell("SL", 7),
          headerCell("IEEE Event list", 33),
          headerCell("Date", 16),
          headerCell("Duration", 16),
          headerCell("Location", 18),
          headerCell("Mode", 10),
        ],
      }),
      ...sorted.map(
        (ev, idx) =>
          new TableRow({
            children: [
              bodyCell(`${ev.slNo || idx + 1}.`, 7),
              bodyCell(ev.title, 33, AlignmentType.LEFT),
              bodyCell(ev.dateText, 16),
              bodyCell(ev.duration || "", 16),
              bodyCell(ev.location || "", 18),
              bodyCell(ev.mode, 10),
            ],
          })
      ),
    ],
  });

  // 3. Year-wise Event Details
  const detailChildren: (Paragraph | Table)[] = [
    summaryTable,
    new Paragraph({ children: [new PageBreak()] }),
  ];

  for (const year of years) {
    const yearEvents = sorted.filter((e) => e.year === year);
    detailChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 200, after: 320 },
        children: [
          new TextRun({
            text: `IEEE DIBRUGARH UNIVERSITY EVENTS ${year}`,
            bold: true,
            underline: { type: UnderlineType.SINGLE },
            size: 36,
            color: "003B5C",
            font: "Calibri",
          }),
        ],
      })
    );

    for (let i = 0; i < yearEvents.length; i++) {
      const ev = yearEvents[i];
      detailChildren.push(
        new Paragraph({
          spacing: { before: 220, after: 100 },
          children: [
            new TextRun({
              text: `${i + 1}. `,
              bold: true,
              size: 26,
              font: "Calibri",
            }),
            new TextRun({
              text: ev.title,
              bold: true,
              underline: { type: UnderlineType.SINGLE },
              size: 26,
              font: "Calibri",
            }),
          ],
        })
      );

      // Meta summary line if description doesn't already cover it
      const metaParts = [
        `Date: ${ev.dateText}`,
        ev.duration ? `Duration: ${ev.duration}` : null,
        ev.location ? `Location: ${ev.location}` : null,
        `Mode: ${ev.mode}`,
        `Organizer: ${ev.organizer}`,
      ].filter(Boolean);

      detailChildren.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: metaParts.join("  |  "),
              size: 18,
              color: "475569",
              italics: true,
              font: "Calibri",
            }),
          ],
        })
      );

      // Rich-text description paragraphs
      const richParagraphs = htmlToDocxParagraphs(ev.descriptionHtml);
      detailChildren.push(...richParagraphs);

      // Embedded images
      if (Array.isArray(ev.images) && ev.images.length > 0) {
        for (const img of ev.images) {
          const resolved = await resolveImageBuffer(img.url);
          if (resolved) {
            detailChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 120, after: 80 },
                children: [
                  new ImageRun({
                    data: resolved.data,
                    type: resolved.type,
                    transformation: {
                      width: 420,
                      height: 280,
                    },
                  }),
                ],
              })
            );
            if (img.caption) {
              detailChildren.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 120 },
                  children: [
                    new TextRun({
                      text: img.caption,
                      italics: true,
                      size: 18,
                      color: "64748B",
                      font: "Calibri",
                    }),
                  ],
                })
              );
            }
          }
        }
      }
    }

    if (year !== years[years.length - 1]) {
      detailChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }

  const doc = new Document({
    numbering: {
      config: [
        {
          reference: "ieee-ordered-list",
          levels: [
            {
              level: 0,
              format: LevelFormat.DECIMAL,
              text: "%1.",
              alignment: AlignmentType.START,
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1000,
              right: 1000,
              bottom: 1000,
              left: 1000,
            },
          },
        },
        children: [...coverChildren, ...detailChildren],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
