import { describe, expect, it } from "vitest";
import JSZip from "jszip";
import { Document, Packer, Paragraph, Tab, Table, TableCell, TableRow, TabStopType, TextRun } from "docx";
import { fillTemplate, parseTemplateContent, readTemplateParagraphs } from "@/lib/docx-template";

/**
 * The Word model of a CV: its paragraphs are read in segments of one
 * formatting, and new words land back in the same segments without touching
 * the layout around them.
 */
async function sampleCv(): Promise<Buffer> {
  const document = new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text: "Camille Martin", bold: true, size: 36 })] }),
          new Paragraph({
            tabStops: [{ type: TabStopType.RIGHT, position: 9000 }],
            children: [new TextRun({ text: "Stagiaire data", bold: true }), new TextRun({ text: " - Acme" }), new TextRun({ children: [new Tab(), "juin 2025"], color: "777777" })],
          }),
          new Paragraph({ children: [new TextRun("Analyse des ventes & tableaux de bord <Power BI>")] }),
          new Paragraph({ children: [new TextRun("Organisation d'un tournoi")] }),
          new Table({
            rows: [new TableRow({ children: [new TableCell({ children: [new Paragraph("Python, SQL")] })] })],
          }),
        ],
      },
    ],
  });
  return Packer.toBuffer(document);
}

async function bodyOf(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  return (await zip.file("word/document.xml")?.async("string")) ?? "";
}

describe("Word CV model", () => {
  it("reads each paragraph in segments of one formatting, split at tabs", async () => {
    const paragraphs = await readTemplateParagraphs(await sampleCv());
    expect(paragraphs.map((paragraph) => paragraph.segments)).toEqual([
      ["Camille Martin"],
      ["Stagiaire data", " - Acme", "juin 2025"],
      ["Analyse des ventes & tableaux de bord <Power BI>"],
      ["Organisation d'un tournoi"],
      ["Python, SQL"],
    ]);
    expect(paragraphs.map((paragraph) => paragraph.id)).toEqual([1, 2, 3, 4, 5]);
  });

  it("writes new words into the same segments and keeps the formatting", async () => {
    const filled = await fillTemplate(await sampleCv(), [
      { id: 2, segments: ["Analyste data", " - Acme", "juin 2025"] },
      { id: 3, segments: ["Prévision des ventes avec R & Python"] },
    ]);
    const paragraphs = await readTemplateParagraphs(filled);
    expect(paragraphs[1].segments).toEqual(["Analyste data", " - Acme", "juin 2025"]);
    expect(paragraphs[2].segments).toEqual(["Prévision des ventes avec R & Python"]);
    const xml = await bodyOf(filled);
    expect(xml).toMatch(/<w:b\/>[\s\S]*?Analyste data/);
    expect(xml).toContain("<w:tab/>");
    expect(xml).toContain('w:color w:val="777777"');
  });

  it("removes a paragraph, but only empties the last one of a table cell", async () => {
    const filled = await fillTemplate(await sampleCv(), [
      { id: 4, segments: null },
      { id: 5, segments: null },
    ]);
    const xml = await bodyOf(filled);
    expect(xml).not.toContain("tournoi");
    expect(xml).not.toContain("Python, SQL");
    expect(xml).toMatch(/<w:tc>[\s\S]*<w:p[\s>][\s\S]*<\/w:tc>/);
    expect((await readTemplateParagraphs(filled)).map((paragraph) => paragraph.segments[0])).toEqual([
      "Camille Martin",
      "Stagiaire data",
      "Analyse des ventes & tableaux de bord <Power BI>",
    ]);
  });

  it("puts a reply with another number of segments in the first one", async () => {
    const filled = await fillTemplate(await sampleCv(), [{ id: 2, segments: ["Analyste data chez Acme"] }]);
    expect((await readTemplateParagraphs(filled))[1].segments).toEqual(["Analyste data chez Acme", "", ""]);
  });

  it("rewrites a text box and the copy old Word versions read", async () => {
    const box = (tag: string) => `<${tag}><w:txbxContent><w:p><w:r><w:t>Profil curieux</w:t></w:r></w:p></w:txbxContent></${tag}>`;
    const zip = new JSZip();
    zip.file(
      "word/document.xml",
      `<w:document><w:body><w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps">${box("wps:txbx")}</mc:Choice><mc:Fallback>${box("v:textbox")}</mc:Fallback></mc:AlternateContent></w:r></w:p><w:p><w:r><w:t>Fin</w:t></w:r></w:p></w:body></w:document>`,
    );
    const model = await zip.generateAsync({ type: "nodebuffer" });
    expect((await readTemplateParagraphs(model)).map((paragraph) => paragraph.segments)).toEqual([["Profil curieux"], ["Fin"]]);
    const xml = await bodyOf(await fillTemplate(model, [{ id: 1, segments: ["Profil orienté data"] }]));
    expect(xml.match(/Profil orienté data/g)).toHaveLength(2);
    expect(xml).not.toContain("curieux");
  });

  it("refuses an archive that swells far past a CV once unzipped", async () => {
    const zip = new JSZip();
    zip.file("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>CV</w:t></w:r></w:p></w:body></w:document>");
    zip.file("word/media/huge.bin", new Uint8Array(70 * 1024 * 1024));
    const bomb = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
    expect(bomb.length).toBeLessThan(1024 * 1024);
    await expect(readTemplateParagraphs(bomb)).rejects.toThrow(/trop lourd/);
  }, 60_000);

  it("refuses a file that is not a Word document", async () => {
    await expect(readTemplateParagraphs(Buffer.from("pas un docx"))).rejects.toThrow(/document Word/);
  });

  it("reads a stored CV and drops what is malformed", () => {
    expect(parseTemplateContent('[{"id":1,"original":["a"],"segments":["b"]},{"id":2,"original":["c"],"segments":null},{"id":"x"}]')).toEqual([
      { id: 1, original: ["a"], segments: ["b"] },
      { id: 2, original: ["c"], segments: null },
    ]);
    expect(parseTemplateContent("oops")).toBeNull();
  });
});
