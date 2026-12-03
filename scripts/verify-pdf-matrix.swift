import AppKit
import PDFKit
import Foundation

let pdfDirectory = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let headingsURL = URL(fileURLWithPath: CommandLine.arguments[2])
let contactDirectory = URL(fileURLWithPath: CommandLine.arguments[3], isDirectory: true)
try FileManager.default.createDirectory(at: contactDirectory, withIntermediateDirectories: true)
let headingsByLocale = try JSONSerialization.jsonObject(with: Data(contentsOf: headingsURL)) as! [String: [String]]
let locales = ["sk", "cs", "en", "de", "pl", "ru", "uk", "hu"]
let templates = ["modern", "editorial", "creative", "professional"]

func normalize(_ value: String) -> String {
  value.folding(options: [.diacriticInsensitive, .caseInsensitive], locale: Locale(identifier: "en_US_POSIX"))
    .unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) }.map(String.init).joined()
}

struct HeadingHit { let page: Int; let y: Double }
func headingPosition(_ heading: String, pages: [PDFPage]) -> HeadingHit? {
  let words = heading.split(whereSeparator: { $0.isWhitespace }).map { normalize(String($0)) }.filter { !$0.isEmpty }
  if words.isEmpty { return HeadingHit(page: 0, y: 0) }
  for (pageIndex, page) in pages.enumerated() {
    let bounds = page.bounds(for: .mediaBox)
    var lines: [(Double, String)] = []
    for y in stride(from: 0.0, through: Double(bounds.height), by: 2.0) {
      let raw = page.selection(for: CGRect(x: 0, y: y, width: bounds.width, height: 5))?.string ?? ""
      let line = normalize(raw)
      if !line.isEmpty && lines.last?.1 != line { lines.append((y, line)) }
    }
    let hits = words.map { word in lines.compactMap { $0.1.contains(word) ? $0.0 : nil } }
    guard hits.allSatisfy({ !$0.isEmpty }) else { continue }
    if words.count == 1, let y = hits[0].first { return HeadingHit(page: pageIndex, y: y) }
    for y in hits[0] where hits.dropFirst().allSatisfy({ positions in positions.contains(where: { abs($0 - y) <= 18 }) }) {
      return HeadingHit(page: pageIndex, y: y)
    }
  }
  return nil
}

func pngData(_ image: NSImage) -> Data? {
  guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data: tiff) else { return nil }
  return bitmap.representation(using: .png, properties: [:])
}

var results: [[String: Any]] = []
var localeImages: [String: [[NSImage]]] = [:]
for locale in locales {
  var templateImages: [[NSImage]] = []
  for template in templates {
    let url = pdfDirectory.appendingPathComponent("\(locale)-\(template).pdf")
    guard let pdf = PDFDocument(url: url) else { fatalError("Unable to open \(url.lastPathComponent)") }
    let pages = (0..<pdf.pageCount).compactMap { pdf.page(at: $0) }
    let documentText = pdf.string ?? ""
    let raw = String(decoding: try Data(contentsOf: url), as: UTF8.self)
    let pageImages = pages.map { $0.thumbnail(of: NSSize(width: 420, height: 594), for: .mediaBox) }
    templateImages.append(pageImages)

    let expected = (headingsByLocale[locale] ?? []).enumerated()
      .filter { (template == "modern" || template == "creative") || $0.offset != 1 }
      .map { $0.element }
    let positions = expected.map { headingPosition($0, pages: pages) }
    let missing = expected.enumerated().compactMap { positions[$0.offset] == nil ? $0.element : nil }
    let orderIndexes = (template == "modern" || template == "creative") ? [2, 3, 6, 7, 8, 9, 10] : [1, 2, 5, 6, 7, 8, 9]
    let headingsOrder = expected.enumerated().filter { orderIndexes.contains($0.offset) }
      .compactMap { index, _ in positions[index].map { Double($0.page) * 1000 + Double(pages[$0.page].bounds(for: .mediaBox).height) - $0.y } }
    let ordered = zip(headingsOrder, headingsOrder.dropFirst()).allSatisfy { $0 <= $1 }
    let a4 = !pages.isEmpty && pages.allSatisfy {
      let bounds = $0.bounds(for: .mediaBox)
      return abs(bounds.width - 595.28) < 1 && abs(bounds.height - 841.89) < 1
    }
    let pageTextLengths = pages.map { ($0.string ?? "").count }
    var issues: [String] = []
    if !missing.isEmpty { issues.append("missing headings: " + missing.joined(separator: ", ")) }
    if !ordered { issues.append("single-column section headings are out of visual order") }
    if !a4 { issues.append("non-A4 page dimensions") }
    if !raw.contains("/Lang (\(locale))") { issues.append("PDF language metadata mismatch") }
    if documentText.count <= 1000 { issues.append("PDF text is not extractable") }
    if documentText.contains("�") { issues.append("replacement glyph found") }
    if !["Žluťoučký", "Łódź", "árvíztűrő", "Русский текст", "Українська їжак"].allSatisfy(documentText.contains) { issues.append("representative Unicode text is missing") }
    if pageTextLengths.contains(0) { issues.append("empty page found") }
    results.append([
      "locale": locale, "template": template, "pages": pages.count,
      "expectedHeadings": expected.count, "verifiedHeadings": expected.count - missing.count,
      "a4": a4, "languageMetadata": raw.contains("/Lang (\(locale))"),
      "selectableText": documentText.count > 1000, "replacementGlyph": documentText.contains("�"),
      "unicodeSample": ["Žluťoučký", "Łódź", "árvíztűrő", "Русский текст", "Українська їжак"].allSatisfy(documentText.contains),
      "pageTextLengths": pageTextLengths, "missingHeadings": missing, "issues": issues,
    ])
  }
  localeImages[locale] = templateImages
}

for locale in locales {
  let columns = localeImages[locale]!
  let rows = columns.map { $0.count }.max() ?? 1
  let cellWidth = 420, cellHeight = 594, padding = 20, header = 44
  let sheet = NSImage(size: NSSize(width: padding + (cellWidth + padding) * columns.count, height: header + padding + (cellHeight + padding) * rows))
  sheet.lockFocus()
  NSColor.white.setFill()
  NSRect(origin: .zero, size: sheet.size).fill()
  for (column, template) in templates.enumerated() {
    (template as NSString).draw(at: NSPoint(x: CGFloat(padding + column * (cellWidth + padding)), y: sheet.size.height - 30), withAttributes: [.font: NSFont.boldSystemFont(ofSize: 16), .foregroundColor: NSColor.black])
    for page in 0..<columns[column].count {
      let y = sheet.size.height - CGFloat(header + padding + (page + 1) * (cellHeight + padding))
      columns[column][page].draw(in: NSRect(x: CGFloat(padding + column * (cellWidth + padding)), y: y + 24, width: CGFloat(cellWidth), height: CGFloat(cellHeight)))
      ("Page \(page + 1)" as NSString).draw(at: NSPoint(x: CGFloat(padding + column * (cellWidth + padding)), y: y + 3), withAttributes: [.font: NSFont.systemFont(ofSize: 11), .foregroundColor: NSColor.darkGray])
    }
  }
  sheet.unlockFocus()
  if let data = pngData(sheet) { try data.write(to: contactDirectory.appendingPathComponent("\(locale)-contact.png")) }
}

let report = try JSONSerialization.data(withJSONObject: ["sampleCount": results.count, "results": results], options: [.prettyPrinted, .sortedKeys])
print(String(decoding: report, as: UTF8.self))
if results.count != 32 || results.contains(where: { !($0["issues"] as! [String]).isEmpty }) { exit(1) }
