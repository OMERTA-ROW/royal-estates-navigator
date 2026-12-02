import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import JSZip from "jszip";
import { LEGAL_DISCLAIMER } from "@/lib/dekalb";

export interface DraftExportInput {
  title: string;
  body: string;
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    if (!rawLine.trim()) {
      out.push("");
      continue;
    }
    let current = "";
    for (const word of rawLine.split(/\s+/)) {
      if (!current) {
        current = word;
      } else if (current.length + 1 + word.length <= maxChars) {
        current += ` ${word}`;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out;
}

/**
 * Generates a clearly watermarked PDF ("DRAFT — FOR REVIEW ONLY") in the browser.
 */
export async function generateDraftPdfBlob(input: DraftExportInput): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 612;
  const pageHeight = 792;
  const margin = 52;
  const lineHeight = 14;

  const contentWithDisclaimer = input.body.includes(LEGAL_DISCLAIMER)
    ? input.body
    : `${input.body}\n\n${LEGAL_DISCLAIMER}`;

  const lines = wrapTextLines(contentWithDisclaimer, 82);

  const addPageWithWatermark = (isFirst: boolean) => {
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    // Diagonal watermark across page
    page.drawText("DRAFT — FOR REVIEW ONLY", {
      x: 110,
      y: 260,
      size: 38,
      font: bold,
      color: rgb(0.86, 0.86, 0.86),
      rotate: degrees(42),
    });
    // Top banner
    page.drawText("WATERMARKED DRAFT — FOR REVIEW ONLY — DO NOT FILE WITHOUT REVIEW", {
      x: margin,
      y: pageHeight - 32,
      size: 8.5,
      font: bold,
      color: rgb(0.65, 0.15, 0.15),
    });
    // Footer disclaimer
    page.drawText(LEGAL_DISCLAIMER, {
      x: margin,
      y: 26,
      size: 8,
      font,
      color: rgb(0.4, 0.4, 0.4),
    });

    let y = pageHeight - 58;
    if (isFirst) {
      page.drawText(input.title.slice(0, 80), {
        x: margin,
        y,
        size: 14,
        font: bold,
        color: rgb(0.1, 0.1, 0.1),
      });
      y -= 24;
    }
    return { page, y };
  };

  let { page, y } = addPageWithWatermark(true);
  for (const line of lines) {
    if (y < 52) {
      ({ page, y } = addPageWithWatermark(false));
    }
    if (line) {
      page.drawText(line, {
        x: margin,
        y,
        size: 10,
        font,
        color: rgb(0.12, 0.12, 0.12),
      });
    }
    y -= lineHeight;
  }

  const bytes = await pdfDoc.save();
  return new Blob([bytes as BlobPart], { type: "application/pdf" });
}

function xmlEscape(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Generates a clearly watermarked DOCX ("DRAFT — FOR REVIEW ONLY") in the browser.
 */
export async function generateDraftDocxBlob(input: DraftExportInput): Promise<Blob> {
  const contentWithDisclaimer = input.body.includes(LEGAL_DISCLAIMER)
    ? input.body
    : `${input.body}\n\n${LEGAL_DISCLAIMER}`;

  const paragraphs = [
    "WATERMARKED DRAFT — FOR REVIEW ONLY — DO NOT FILE WITHOUT REVIEW",
    input.title,
    ...contentWithDisclaimer.replace(/\r\n/g, "\n").split("\n"),
  ];

  const bodyXml = paragraphs
    .map((line, idx) => {
      const escaped = xmlEscape(line);
      const isBanner = idx === 0;
      const isTitle = idx === 1;
      const rPr = isBanner
        ? `<w:rPr><w:b/><w:color w:val="A62626"/><w:sz w:val="18"/></w:rPr>`
        : isTitle
          ? `<w:rPr><w:b/><w:sz w:val="28"/></w:rPr>`
          : `<w:rPr><w:sz w:val="22"/></w:rPr>`;
      return `<w:p><w:r>${rPr}<w:t xml:space="preserve">${escaped}</w:t></w:r></w:p>`;
    })
    .join("");

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}<w:sectPr/></w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zip = new JSZip();
  zip.file("[Content_Types].xml", contentTypesXml);
  zip.file("_rels/.rels", relsXml);
  zip.file("word/document.xml", documentXml);

  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}
