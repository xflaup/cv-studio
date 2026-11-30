# CVMAKER by xflaup

An open-source creative CV and resume builder with multiple layouts, profile photo support, live preview and downloadable PDF export.

## Project introduction

CVMAKER helps people create a clear, polished CV without wrestling with page layout software. Edit your experience and personal details in a focused workspace, see the document take shape immediately, and download it as a real A4 PDF.

The project favors thoughtful typography, flexible layouts and privacy by default. CVMAKER is free and open source under the MIT License. Your document is saved locally in your browser; the app does not require an account or send CV data to a service.

## Visual identity

![CVMAKER by xflaup](public/brand/logo.svg)

The identity uses a minimal document mark and a restrained editorial palette: charcoal `#29252D`, violet `#7652A5`, warm background `#F7F5F1`, and soft neutral surfaces.

- [Full logo for light backgrounds](public/brand/logo.svg)
- [Full logo for dark backgrounds](public/brand/logo-dark.svg)
- [Compact logo](public/brand/logo-compact.svg)
- [Icon mark](public/brand/icon.svg)
- [Favicon](public/favicon.svg)

## Features

- Four distinct CV layouts: Modern Sidebar, Editorial, Creative Split and Professional
- Slovak and English interface and CV document labels
- Live preview that reflects the selected language, layout and accent color
- Editable personal information, optional Date of Birth and professional profile
- Work experience and education, including a location for each entry
- Technical and soft skills with optional categories and proficiency levels
- Languages with CEFR proficiency levels
- Optional certificates and competitions or awards, with entry locations
- Optional driving licence categories and interests
- Visibility controls that hide sections without deleting their data
- JPG, PNG and WebP profile photo upload, resized and compressed in the browser
- Five accent colors and responsive editor / preview modes
- LocalStorage autosave and reset
- Manage multiple independent CV documents: create, open, duplicate, rename and delete
- Import and export individual CVs as versioned `.cvmaker.json` files
- One-time migration of the previous single-CV save into the document library
- A4 PDF generation and direct download with selectable text, multiple-page support and Slovak diacritics
- Per-document section ordering, typography and page-spacing controls
- Per-document Undo / Redo with keyboard shortcuts and grouped typing history
- No backend, account system or cloud synchronization

The optional Date of Birth field is saved as `YYYY-MM-DD` and displayed as `DD.MM.YYYY` in Slovak or `DD/MM/YYYY` in English. It is omitted from the CV when left empty.

## Screenshots

Application screenshots will be added here in a future update.

## Technology stack

- [Next.js](https://nextjs.org/) App Router
- [React](https://react.dev/)
- [TypeScript](https://www.typescriptlang.org/)
- [Tailwind CSS](https://tailwindcss.com/)
- [@react-pdf/renderer](https://react-pdf.org/) for downloadable PDF generation
- [@fontsource/noto-sans](https://fontsource.org/fonts/noto-sans) for PDF text with Central European glyphs
- ESLint for code linting

## Requirements

- Node.js 20.9.0 or newer (required by the installed Next.js version)
- npm
- Git

## Installation and local development

Clone the repository:

```sh
git clone https://github.com/xflaup/cv-studio.git
cd cv-studio
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Production build

Create an optimized production build:

```sh
npm run build
```

Start the production server:

```sh
npm run start
```

The production app is served at [http://localhost:3000](http://localhost:3000) by default. Run the linter with `npm run lint`.

## How to use

1. Open **Documents** to manage CVs. Create a new document, open an existing one, or duplicate it before making a tailored version.
2. Choose **SK** or **EN** in the editor. The interface and generated CV labels change language; your own text stays as entered.
3. Choose one of the four CV layouts. Switching layouts does not remove your information.
4. Enter your name, contact details, optional Date of Birth and professional profile.
5. Add experience, education, skills, languages, certificates, awards, driving licence categories and interests as needed. Add a location to relevant individual entries when useful.
6. Use each optional section’s visibility control to hide it from the CV while keeping its data.
7. Optionally upload a JPG, PNG or WebP profile photo. CVMAKER resizes and compresses it in your browser before saving it locally.
8. Choose an accent color and review the live preview.
9. Select **Export PDF** to generate and download an A4 PDF using the selected layout and language. In **Documents**, use **Export JSON** to save one CV for backup or transfer, or **Import JSON** to add a CVMAKER export as a new document.
10. Expand **Design** to customize typography, choose Compact, Balanced or Spacious spacing, fine-tune the page layout, and reorder sections. Modern Sidebar and Creative Split keep Skills and Languages in the sidebar; the remaining sections can be reordered in the main content area. Editorial and Professional use one main content area. Use the adjacent arrow controls as an alternative to dragging.

Undo and Redo are available during the current editing session with the toolbar buttons or `Ctrl/Cmd + Z`, `Ctrl/Cmd + Shift + Z` and `Ctrl + Y`. Text edits in the same field are grouped during short typing intervals. History is isolated by document, limited to 50 snapshots per document, and remains in memory only until the page is closed or refreshed; the CV itself continues to autosave.

Use **Reset** to clear the CV from this browser after confirming the action.

## Privacy

CVMAKER stores your documents in LocalStorage in the browser you are using. Profile photos are resized in the browser and stored with their CV. The application has no backend, account system or cloud synchronization, and it does not send personal information to an external service. Clearing this browser's site data removes locally saved documents. The previous single-CV LocalStorage format is migrated to the document library on first launch; the old copy is removed only after the new store is written and verified. New design preferences are stored in each document. Editing history is session-only and is not included in LocalStorage or JSON exports.

CVMAKER JSON exports use format version 2 and include the CV, section order and design settings. Version 1 exports remain supported; missing design settings are filled with safe defaults when imported.

## Project structure

```text
cv-studio/
├── public/
│   ├── brand/                  # CVMAKER SVG logos and icon mark
│   ├── favicon.svg             # CVMAKER browser icon
│   └── fonts/                  # Licensed Noto Sans PDF font files
├── src/
│   ├── app/
│   │   ├── globals.css         # Application and responsive styles
│   │   ├── icon.svg            # CVMAKER application icon
│   │   ├── layout.tsx          # Root layout and page metadata
│   │   └── page.tsx            # CV editor, document manager and export actions
│   ├── components/
│   │   ├── SectionOrderEditor.tsx # Accessible pointer and arrow controls for section order
│   │   ├── CVDocument.tsx      # Localized PDF document templates
│   │   └── ResumePreview.tsx   # Localized live HTML CV templates
│   └── lib/
│       ├── cv-types.ts         # Shared CV types, defaults and date formatting
│       ├── document-storage.ts # Versioned LocalStorage, migration and JSON format
│       ├── edit-history.ts     # Bounded, per-document in-memory undo / redo
│       └── i18n.ts             # Strongly typed English and Slovak copy
├── LICENSE
├── package.json
└── README.md
```

## Contributing

Contributions are welcome. To propose a change:

1. Fork the repository.
2. Create a focused branch from the default branch, for example `git checkout -b feat/template-improvements`.
3. Make your changes and run `npm run lint` and `npx next build --webpack`.
4. Commit the changes in your fork and push the branch.
5. Open a pull request with a concise description of the change and any relevant screenshots.

Please keep the local-first privacy model and describe user-facing changes in your pull request.

## License

CVMAKER is released under the [MIT License](LICENSE).

## Author

**xflaup**

- GitHub: [github.com/xflaup](https://github.com/xflaup)
- Project repository: [github.com/xflaup/cv-studio](https://github.com/xflaup/cv-studio)
