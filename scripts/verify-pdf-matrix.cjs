/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const renderer = require("@react-pdf/renderer");
const fontkit = require("fontkit");

const root = path.resolve(__dirname, "..");
const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), "cvmaker-pdf-matrix-"));
const locales = ["sk", "cs", "en", "de", "pl", "ru", "uk", "hu"];
const templates = ["modern", "editorial", "creative", "professional"];
const fontFiles = fs.readdirSync(path.join(root, "public/fonts")).filter(file => /^noto-sans-(?:latin|cyrillic)(?:-ext)?-(?:400|700)-normal\.woff$/.test(file));
const fonts = fontFiles.map(file => fontkit.openSync(path.join(root, "public/fonts", file)));
const checkedGlyphs = [...new Set("áäčďéíľĺňóôŕšťúýžąćęłńśźżőűăâîșțÄÖÜßŘůěяёйыэЄІЇҐґієї")];
const missingGlyphs = checkedGlyphs.filter(char => fonts.every(font => font.glyphForCodePoint(char.codePointAt(0)).id === 0));

renderer.Font.register = ((register) => descriptor => register({
  ...descriptor,
  src: typeof descriptor.src === "string" && descriptor.src.startsWith("/fonts/")
    ? `data:font/woff;base64,${fs.readFileSync(path.join(root, "public", descriptor.src.slice(1))).toString("base64")}`
    : descriptor.src,
}))(renderer.Font.register.bind(renderer.Font));

for (const extension of [".ts", ".tsx"]) {
  require.extensions[extension] = (mod, filename) => {
    const output = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
    }).outputText;
    mod._compile(output, filename);
  };
}
const resolveFilename = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain, options) {
  if (request.startsWith("@/")) request = path.join(root, "src", request.slice(2));
  return resolveFilename.call(this, request, parent, isMain, options);
};

const { emptyCV } = require("../src/lib/cv-types.ts");
const { t } = require("../src/lib/i18n.ts");
const CVDocument = require("../src/components/CVDocument.tsx").default;

function fixture(language, template) {
  const cv = structuredClone(emptyCV);
  cv.language = language;
  cv.template = template;
  cv.personal.name = "Žaneta Łukasz őrület Иваненко Іваненко";
  cv.personal.email = "zaneta@example.com";
  cv.profile = "Žluťoučký kůň úpěl ďábelské ódy; Łódź, gęślą jaźń; árvíztűrő tükörfúrógép; ÄÖÜ; Русский текст; Українська їжак, ґанок.";
  cv.experience = Array.from({ length: 10 }, (_, index) => ({
    id: `work-${index}`, position: `Engineer ${index + 1}`, company: "Example Labs", location: "Žilina",
    start: "2020", end: "2025", description: `Příliš žluťoučký kůň úpěl ďábelské ódy. Розробка програмного забезпечення ${index + 1}.`,
    achievements: `Reduced processing time by ${index + 1} percent.`,
  }));
  cv.education = [{ id: "education-1", institution: "Univerzita Komenského", degree: "Computer Science", start: "2016", end: "2020", description: "Vývoj aplikácií a informačných systémov." }];
  cv.skills = [{ id: "skill-1", name: "TypeScript", category: "programming", level: "advanced" }];
  cv.languages = [{ id: "language-1", language: "Українська", level: "native" }];
  cv.certifications = [{ id: "certificate-1", name: "Accessibility", issuer: "Example Labs", date: "2024", url: "https://example.com/certificate", idNumber: "CV-2024-01" }];
  cv.awards = [{ id: "award-1", name: "European Design Prize", organizer: "Example Labs", result: "Winner", year: "2025", description: "Recognition for accessible digital services." }];
  cv.drivingLicense = ["B"];
  cv.interests = [{ id: "interest-1", name: "Community volunteering" }];
  return cv;
}

async function main() {
  if (missingGlyphs.length) throw new Error(`Bundled fonts lack glyphs: ${missingGlyphs.join(" ")}`);
  const expected = Object.fromEntries(locales.map(locale => {
    const labels = t(locale);
    return [locale, [labels.pdfDocument, labels.contact, labels.about, labels.work, labels.techSkills, labels.languagesDoc, labels.educationDoc, labels.certificationsDoc, labels.awardsDoc, labels.drivingDoc, labels.interestsDoc]];
  }));
  const headingsPath = path.join(outputDir, "headings.json");
  fs.writeFileSync(headingsPath, JSON.stringify(expected));

  for (const locale of locales) for (const template of templates) {
    const bytes = await renderer.renderToBuffer(React.createElement(CVDocument, { cv: fixture(locale, template), mode: "digital" }));
    fs.writeFileSync(path.join(outputDir, `${locale}-${template}.pdf`), bytes);
  }

  const swiftReport = execFileSync("swift", [path.join(__dirname, "verify-pdf-matrix.swift"), outputDir, headingsPath, path.join(outputDir, "contact-sheets")], {
    encoding: "utf8",
    env: { ...process.env, CLANG_MODULE_CACHE_PATH: path.join(os.tmpdir(), "cvmaker-swift-module-cache") },
  });
  const report = JSON.parse(swiftReport);
  report.fonts = { bundledFiles: fontFiles.length, checkedGlyphs: checkedGlyphs.length, missingGlyphs };
  report.outputDir = outputDir;
  console.log(JSON.stringify(report, null, 2));
  if (report.results.length !== 32 || report.results.some(result => result.issues.length)) process.exitCode = 1;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
