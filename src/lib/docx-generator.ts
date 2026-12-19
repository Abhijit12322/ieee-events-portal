import fs from "fs/promises";
import path from "path";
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
  VerticalAlign,
  WidthType,
} from "docx";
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
  highlight?: boolean;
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
        highlight: style.highlight ? "yellow" : undefined,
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
  if (tag === "mark") nextStyle.highlight = true;
  if (tag === "a") {
    nextStyle.color = "00629B";
    nextStyle.underline = true;
  }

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
        if (runs.length > 0) {
          paragraphs.push(
            new Paragraph({
              alignment,
              spacing: { after: 100, line: 276 },
              children: runs,
            })
          );
        }
      } else if (tag === "h1" || tag === "h2" || tag === "h3") {
        const runs = extractTextRuns($, el, { bold: true, color: "0F172A" });
        paragraphs.push(
          new Paragraph({
            alignment,
            heading:
              tag === "h1"
                ? HeadingLevel.HEADING_2
                : tag === "h2"
                ? HeadingLevel.HEADING_3
                : HeadingLevel.HEADING_4,
            spacing: { before: 120, after: 80 },
            children: runs,
          })
        );
      } else if (tag === "ul") {
        const isTaskList = $el.attr("data-type") === "taskList";
        $el.find("li").each((__, li) => {
          const $li = $(li);
          const checked = $li.attr("data-checked") === "true";
          const runs = extractTextRuns($, li);
          if (isTaskList) {
            paragraphs.push(
              new Paragraph({
                indent: { left: 360 },
                spacing: { after: 60, line: 260 },
                children: [
                  new TextRun({
                    text: checked ? "☑ " : "☐ ",
                    font: "Calibri",
                    size: 22,
                    color: "00629B",
                  }),
                  ...runs,
                ],
              })
            );
          } else {
            paragraphs.push(
              new Paragraph({
                bullet: { level: 0 },
                spacing: { after: 60, line: 260 },
                children: runs,
              })
            );
          }
        });
      } else if (tag === "ol") {
        $el.find("li").each((__, li) => {
          const runs = extractTextRuns($, li);
          paragraphs.push(
            new Paragraph({
              numbering: { reference: "ieee-ordered-list", level: 0 },
              spacing: { after: 60, line: 260 },
              children: runs,
            })
          );
        });
      } else if (tag === "blockquote") {
        const runs = extractTextRuns($, el, { italics: true, color: "475569" });
        paragraphs.push(
          new Paragraph({
            indent: { left: 420 },
            border: {
              left: { style: BorderStyle.SINGLE, size: 12, color: "00629B" },
            },
            spacing: { before: 80, after: 100, line: 260 },
            children: runs,
          })
        );
      } else if (tag === "hr") {
        paragraphs.push(
          new Paragraph({
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: "CBD5E1" },
            },
            spacing: { before: 80, after: 120 },
          })
        );
      } else {
        const runs = extractTextRuns($, el);
        if (runs.length) {
          paragraphs.push(
            new Paragraph({
              spacing: { after: 80, line: 260 },
              children: runs,
            })
          );
        }
      }
    });

  return paragraphs;
}

function readImageDimensions(
  buf: Buffer,
  type: "png" | "jpg" | "gif"
): { width: number; height: number } | null {
  try {
    if (type === "png" && buf.length >= 24 && buf.readUInt32BE(0) === 0x89504e47) {
      return {
        width: buf.readUInt32BE(16),
        height: buf.readUInt32BE(20),
      };
    }

    if (type === "gif" && buf.length >= 10) {
      return {
        width: buf.readUInt16LE(6),
        height: buf.readUInt16LE(8),
      };
    }

    if (type === "jpg" && buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let offset = 2;
      while (offset + 4 < buf.length) {
        if (buf[offset] !== 0xff) {
          offset++;
          continue;
        }
        const marker = buf[offset + 1];
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
          offset += 2;
          continue;
        }
        const len = buf.readUInt16BE(offset + 2);
        if (
          marker >= 0xc0 &&
          marker <= 0xcf &&
          marker !== 0xc4 &&
          marker !== 0xc8 &&
          marker !== 0xcc &&
          offset + 9 < buf.length
        ) {
          return {
            height: buf.readUInt16BE(offset + 5),
            width: buf.readUInt16BE(offset + 7),
          };
        }
        if (len < 2) break;
        offset += 2 + len;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function fitDimensions(
  dims: { width: number; height: number } | null,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  if (!dims || dims.width <= 0 || dims.height <= 0) {
    return { width: maxWidth, height: Math.round(maxWidth * 0.65) };
  }
  const scale = Math.min(maxWidth / dims.width, maxHeight / dims.height);
  return {
    width: Math.max(40, Math.round(dims.width * scale)),
    height: Math.max(40, Math.round(dims.height * scale)),
  };
}

async function resolveImageBuffer(
  url: string
): Promise<{
  data: Buffer;
  type: "png" | "jpg" | "gif";
  dims: { width: number; height: number } | null;
} | null> {
  try {
    if (url.startsWith("data:image/")) {
      const match = url.match(
        /^data:image\/(png|jpeg|jpg|gif|webp);base64,(.+)$/i
      );
      if (!match) return null;
      const ext = match[1].toLowerCase();
      const type = ext === "png" ? "png" : ext === "gif" ? "gif" : "jpg";
      const data = Buffer.from(match[2], "base64");
      return {
        data,
        type,
        dims: readImageDimensions(data, type),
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
      const data = Buffer.from(arr);
      return {
        data,
        type,
        dims: readImageDimensions(data, type),
      };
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
  const yearRange =
    minYear === maxYear ? `${minYear}` : `${minYear}-${maxYear}`;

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
      spacing: { before: 200, after: 400 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 6, color: "CBD5E1" },
      },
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
      spacing: { before: 3200, after: 200 },
      alignment: AlignmentType.CENTER,
      children: [
        new TextRun({
          text: docTitle,
          bold: true,
          size: 76, // 38pt
          color: "0F172A",
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
      children: [
        new TextRun({
          text: docSubtitle,
          size: 38, // 19pt
          color: "334155",
          font: "Calibri",
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 3200 },
      children: [
        new TextRun({
          text: `Total Recorded Events: ${sorted.length}`,
          size: 20,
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
    color: "1E293B",
  };
  const cellBorders = {
    top: tableBorder,
    bottom: tableBorder,
    left: tableBorder,
    right: tableBorder,
  };
  const cellMargins = {
    top: 90,
    bottom: 90,
    left: 110,
    right: 110,
  };

  const headerCell = (text: string, widthPct: number) =>
    new TableCell({
      width: { size: widthPct, type: WidthType.PERCENTAGE },
      shading: { fill: "E6F3FA" },
      borders: cellBorders,
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          children: [
            new TextRun({
              text,
              bold: true,
              size: 21,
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
      margins: cellMargins,
      verticalAlign: VerticalAlign.CENTER,
      children: [
        new Paragraph({
          alignment: align,
          children: [
            new TextRun({
              text: text || "-",
              size: 19,
              color: "0F172A",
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
        cantSplit: true,
        children: [
          headerCell("SL", 7),
          headerCell("IEEE Event list", 33),
          headerCell("Date", 15),
          headerCell("Duration", 16),
          headerCell("Location", 19),
          headerCell("Mode", 10),
        ],
      }),
      ...sorted.map(
        (ev, idx) =>
          new TableRow({
            cantSplit: true,
            children: [
              bodyCell(`${ev.slNo || idx + 1}.`, 7),
              bodyCell(ev.title, 33, AlignmentType.LEFT),
              bodyCell(ev.dateText, 15),
              bodyCell(ev.duration || "-", 16),
              bodyCell(ev.location || "-", 19),
              bodyCell(ev.mode, 10),
            ],
          })
      ),
    ],
  });

  // 3. Year-wise Event Details
  const detailChildren: (Paragraph | Table)[] = [
    new Paragraph({
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: "Events Summary Table",
          bold: true,
          size: 28,
          color: "003B5C",
          font: "Calibri",
        }),
      ],
    }),
    summaryTable,
    new Paragraph({ children: [new PageBreak()] }),
  ];

  const noBorder = { style: BorderStyle.NIL, size: 0, color: "FFFFFF" };
  const invisibleTableBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
    insideHorizontal: noBorder,
    insideVertical: noBorder,
  };
  const invisibleCellBorders = {
    top: noBorder,
    bottom: noBorder,
    left: noBorder,
    right: noBorder,
  };

  for (const year of years) {
    const yearEvents = sorted.filter((e) => e.year === year);
    detailChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 320 },
        keepNext: true,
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
          spacing: { before: 260, after: 80 },
          keepNext: true,
          children: [
            new TextRun({
              text: `${i + 1}. `,
              bold: true,
              size: 26,
              color: "0F172A",
              font: "Calibri",
            }),
            new TextRun({
              text: ev.title,
              bold: true,
              underline: { type: UnderlineType.SINGLE },
              size: 26,
              color: "0F172A",
              font: "Calibri",
            }),
          ],
        })
      );

      // Clean compact metadata line
      const metaParts = [
        ev.dateText,
        ev.duration || null,
        ev.location || null,
        ev.mode,
        ev.organizer,
      ].filter(Boolean);

      detailChildren.push(
        new Paragraph({
          spacing: { after: 100 },
          keepNext: true,
          children: [
            new TextRun({
              text: metaParts.join("  •  "),
              size: 18,
              color: "475569",
              italics: true,
              font: "Calibri",
            }),
          ],
        })
      );

      if (ev.speakers) {
        detailChildren.push(
          new Paragraph({
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: "Speakers: ",
                bold: true,
                size: 21,
                color: "0F172A",
                font: "Calibri",
              }),
              new TextRun({
                text: ev.speakers,
                size: 21,
                color: "1E293B",
                font: "Calibri",
              }),
            ],
          })
        );
      }

      // Rich-text description paragraphs
      const richParagraphs = htmlToDocxParagraphs(ev.descriptionHtml);
      detailChildren.push(...richParagraphs);

      // Embedded images (2-column grid with true aspect ratio when 2+, centered when 1)
      if (Array.isArray(ev.images) && ev.images.length > 0) {
        const resolvedList: Array<{
          data: Buffer;
          type: "png" | "jpg" | "gif";
          dims: { width: number; height: number } | null;
          caption?: string;
        }> = [];

        for (const img of ev.images) {
          const resolved = await resolveImageBuffer(img.url);
          if (resolved) {
            resolvedList.push({ ...resolved, caption: img.caption });
          }
        }

        if (resolvedList.length === 1) {
          const item = resolvedList[0];
          const size = fitDimensions(item.dims, 440, 300);
          detailChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 120, after: item.caption ? 40 : 140 },
              children: [
                new ImageRun({
                  data: item.data,
                  type: item.type,
                  transformation: size,
                }),
              ],
            })
          );
          if (item.caption) {
            detailChildren.push(
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 140 },
                children: [
                  new TextRun({
                    text: item.caption,
                    italics: true,
                    size: 18,
                    color: "64748B",
                    font: "Calibri",
                  }),
                ],
              })
            );
          }
        } else if (resolvedList.length > 1) {
          const hasCaptions = resolvedList.some((r) => Boolean(r.caption?.trim()));

          if (!hasCaptions) {
            // Render pairs in plain centered Paragraphs so Word shows zero table gridlines
            for (let j = 0; j < resolvedList.length; j += 2) {
              const left = resolvedList[j];
              const right = resolvedList[j + 1];
              const leftSize = fitDimensions(left.dims, right ? 235 : 420, 210);
              const children: (ImageRun | TextRun)[] = [
                new ImageRun({
                  data: left.data,
                  type: left.type,
                  transformation: leftSize,
                }),
              ];
              if (right) {
                const rightSize = fitDimensions(right.dims, 235, 210);
                children.push(
                  new TextRun({ text: "    " }),
                  new ImageRun({
                    data: right.data,
                    type: right.type,
                    transformation: rightSize,
                  })
                );
              }
              detailChildren.push(
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 100, after: 120 },
                  children,
                })
              );
            }
          } else {
            const gridRows: TableRow[] = [];
            for (let j = 0; j < resolvedList.length; j += 2) {
              const left = resolvedList[j];
              const right = resolvedList[j + 1];

              const makeImgCell = (
                item?: (typeof resolvedList)[number]
              ): TableCell => {
                if (!item) {
                  return new TableCell({
                    width: { size: 50, type: WidthType.PERCENTAGE },
                    borders: invisibleCellBorders,
                    children: [new Paragraph("")],
                  });
                }
                const size = fitDimensions(item.dims, 240, 200);
                const children: Paragraph[] = [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    spacing: { before: 60, after: 40 },
                    children: [
                      new ImageRun({
                        data: item.data,
                        type: item.type,
                        transformation: size,
                      }),
                    ],
                  }),
                ];
                if (item.caption) {
                  children.push(
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 60 },
                      children: [
                        new TextRun({
                          text: item.caption,
                          italics: true,
                          size: 17,
                          color: "64748B",
                          font: "Calibri",
                        }),
                      ],
                    })
                  );
                }
                return new TableCell({
                  width: { size: 50, type: WidthType.PERCENTAGE },
                  borders: invisibleCellBorders,
                  margins: { top: 60, bottom: 60, left: 80, right: 80 },
                  verticalAlign: VerticalAlign.CENTER,
                  children,
                });
              };

              gridRows.push(
                new TableRow({
                  cantSplit: true,
                  children: [makeImgCell(left), makeImgCell(right)],
                })
              );
            }

            detailChildren.push(
              new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                borders: invisibleTableBorders,
                rows: gridRows,
              })
            );
          }
        }
      }
    }

    if (year !== years[years.length - 1]) {
      detailChildren.push(new Paragraph({ children: [new PageBreak()] }));
    }
  }

  const pageBorder = {
    style: BorderStyle.SINGLE,
    size: 8,
    color: "334155",
    space: 24,
  };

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
              top: 900,
              right: 900,
              bottom: 900,
              left: 900,
            },
            borders: {
              pageBorderTop: pageBorder,
              pageBorderRight: pageBorder,
              pageBorderBottom: pageBorder,
              pageBorderLeft: pageBorder,
            },
          },
        },
        children: [...coverChildren, ...detailChildren],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
