<div align="center">

# MAYA — AI DataPilot

### Enterprise AI Data Analytics, Schema Intelligence & Synthetic Data Generation Platform

[![React](https://img.shields.io/badge/Frontend-React_19_+_TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=000)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js_+_Express-339933?style=for-the-badge&logo=node.js&logoColor=fff)](https://nodejs.org/)
[![MongoDB Atlas](https://img.shields.io/badge/Database-MongoDB_Atlas-47A248?style=for-the-badge&logo=mongodb&logoColor=fff)](https://www.mongodb.com/atlas)
[![Google Gemini](https://img.shields.io/badge/Primary_AI-Google_Gemini-D6A84B?style=for-the-badge&logo=googlegemini&logoColor=000)](https://ai.google.dev/)
[![Groq Whisper](https://img.shields.io/badge/STT-Groq_Whisper_v3_Turbo-F55036?style=for-the-badge)](https://groq.com/)
[![Tailwind CSS](https://img.shields.io/badge/Design-Doomsday_Matte_UI-191B20?style=for-the-badge&logo=tailwindcss&logoColor=D6A84B)](https://tailwindcss.com/)

*Upload any dataset. Understand every schema. Scan quality without overwriting sources. Generate privacy-safe synthetic data. Ask questions by text or voice across 9 languages.*

[Quick Start](#-one-click-launch) · [Live Screenshots](#-live-application-screenshots) · [Architecture](#-architecture) · [API Reference](#-rest-api-reference) · [Assessment Demo](#-assessment-demonstration-flow)

</div>

---

## 📸 Live Application Screenshots

Every screenshot below was captured directly from the live running **MAYA – AI DataPilot** application connected to **MongoDB Atlas**, **Google Gemini**, and **Groq Whisper**.

### 1. Intelligence Overview Dashboard
Dynamic KPIs (Total Records, Detected Columns, Missing Values, Duplicate Records, Data Completeness %, Valid Records) and real-time Recharts visualizations computed directly from MongoDB records — zero fabricated stats.

![MAYA Intelligence Overview Dashboard](docs/screenshots/01-overview-dashboard.png)

### 2. Deep Analytics & Domain-Aware Visualizations
Dynamic chart selection driven by actual detected column types — including Biometric Verification Progress, Financial Components Summary, Visit Type Mix, Approval Status Distribution, and Time-Based Trends.

![MAYA Overview Analytics Charts](docs/screenshots/02-overview-analytics.png)

### 3. Data Workspace & Spreadsheet Grid
Drag-and-drop import (`CSV`, `XLSX`, `XLS`, `JSON`) with multi-row/merged Excel header intelligence, duplicate column disambiguation, automatic exclusion of empty and testing columns (`Amil Testing (Donot Consider This)`), column visibility toggles, search, sort, pagination, inline editing, PII-masked export, and non-destructive dataset versioning.

![MAYA Data Workspace Grid](docs/screenshots/03-data-workspace.png)

### 4. Data Quality Scanning Engine
Automated auditing for missing/null cells, duplicate rows, duplicate identifiers, invalid emails/phones/dates, IQR numeric outliers, inconsistent category casing, payment calculation mismatches, and suspicious cross-field relationships. Approving corrections always creates a **new `DatasetVersion`** while preserving the original dataset untouched.

![MAYA Data Quality Scanner](docs/screenshots/04-data-quality-scanner.png)

### 5. Synthetic Data Generation Studio (Workflows A, B & C)
Generate schema-validated synthetic records from column-only templates (**Workflow A**), safely augment existing datasets without copying real PII (**Workflow B**), or insert records manually via a dynamically generated typed form (**Workflow C**). Exact column names and order are preserved, and every generated record is marked synthetic with fictional identifiers.

![MAYA Synthetic Data Generation Studio](docs/screenshots/05-generate-data.png)

### 6. Ask MAYA — AI Analyst, Voice & Inline Charts
Enterprise conversational analyst grounded on verified backend MongoDB queries with explicit **Active Dataset Mode** vs **Global Knowledge Mode**, inline Recharts visualizations, **Groq Whisper Large V3 Turbo** multilingual speech-to-text, modular browser TTS (replay/stop controls), and on-demand translation into 9 languages.

![MAYA Ask AI Assistant](docs/screenshots/06-ask-maya-assistant.png)

### 7. History, Version Comparison & Reports
Full enterprise auditability across datasets, version deltas, generation jobs, quality scan reports, dashboard snapshots, saved conversations, localized reports, exports, and manual-insert audit logs.

![MAYA History and Reports](docs/screenshots/07-history-reports.png)

---

## ✨ Core Features

| Capability | Highlights |
| :--- | :--- |
| **Universal Schema Intelligence** | Handles arbitrary column names, multi-row & merged Excel headers, duplicate column names (`Owner` vs `Tenant`), HTML `<br>` tags, special characters, very long labels, blank headings, empty columns, and explicit test columns (`Amil Testing (Donot Consider This)`). |
| **Dynamic Dashboards** | Computes real KPIs, numeric summaries, and Recharts Bar/Line/Pie/Donut/Area charts purely from detected column types. Supports version, record source, dimension, date range, and chart-group filtering + JSON snapshot export. |
| **Data Quality Scanner** | Detects missing cells, null placeholders, duplicate rows/IDs, invalid emails/phones/dates, IQR outliers, inconsistent casing, payment formula mismatches, and suspicious cross-field states. Non-destructive fix approval creates a new version. |
| **Synthetic Data Engine** | Batched Gemini structured JSON generation validated with dynamic Zod schemas, deduplication, invalid-row regeneration, inline editing, cancellation support, deterministic fallback, and CSV/Excel download. Strips all PII before pattern extraction. |
| **4-Layer AI Analyst (`MAYA`)** | Persistent system instructions + compact schema context + backend analytics tool execution (never fabricates statistics) + automated live integration tests. |
| **Voice & Multilingual (9 Languages)** | Browser audio recording → Groq `whisper-large-v3-turbo` STT → editable transcript preview → spoken TTS response via provider-independent adapter. Supports **English, Tamil (`தமிழ்`), Telugu (`తెలుగు`), Hindi (`हिन्दी`), Malayalam (`മലയാളം`), Chinese (`中文`), Latin (`Latina`), Spanish (`Español`), and Russian (`Русский`)**. |
| **Doomsday Matte Design System** | Deep Obsidian `#101114`, Matte Charcoal `#191B20`, Graphite `#24272E`, Muted Silver `#A6AAB3`, Soft White `#F2F3F5`, Electric Amber `#D6A84B`, Subtle Gold `#B9924B` with Inter typography and exactly 5 primary navigation sections. |
| **Enterprise Security** | Backend-only API keys, Zod startup env validation, JWT auth, Helmet headers, CORS, rate limiting, file type/size limits, spreadsheet formula-injection sanitization, optional PII masking on export, and explicit confirmation modals before destructive actions. |

---

## 🏗 Architecture

```mermaid
flowchart LR
    UI["React 19 + TypeScript + Vite\n(Doomsday Matte UI)"]
    API["Express + TypeScript REST API\n(JWT · Zod · Rate Limit · Helmet)"]
    DB[("MongoDB Atlas\n13 Collections")]
    ENG["Core Engines\nParser · Schema · Scanner\nAnalytics · Generator · Export"]
    GEM["Google Gemini API\n(gemini-3.5-flash-lite)"]
    GRQ["Groq API\nWhisper Large V3 Turbo STT"]
    TTS["Modular TTS Adapter\n(Browser SpeechSynthesis / Pluggable)"]

    UI <-->|"REST JSON / Blob"| API
    UI --- TTS
    API <--> ENG
    ENG <--> DB
    API <--> GEM
    API <--> GRQ
```

### MongoDB Atlas Collections (13)
`Users` · `Datasets` · `DatasetVersions` · `DatasetSchemas` · `DatasetRecords` · `GenerationJobs` · `ScanReports` · `Dashboards` · `DashboardSnapshots` · `Conversations` · `ChatMessages` · `Reports` · `AuditLogs`

### MAYA's 4-Layer Analyst Architecture
1. **System Instructions** — Persistent enterprise analyst persona forbidding assumed column counts or fabricated statistics.
2. **Schema Context** — Compact metadata of actual detected columns, data types, relationships, and record counts.
3. **Backend Analytics Tool Calling** — Exact aggregations, distributions, missing-value counts, duplicate scans, and chart specs computed directly from MongoDB before Gemini composes the narrative.
4. **Automated Evaluation** — Live integration tests verify exact dataset counts, structured JSON generation, and multilingual translation.

---

## 🚀 One-Click Launch

MAYA ships with ready-to-use launcher scripts for **Windows**, **PowerShell**, and **macOS/Linux**. They automatically check Node.js, create `backend/.env` if missing, install dependencies, seed sample datasets, launch both servers, and open the UI.

### Option 1: Windows Double-Click (`run.bat`)
Simply double-click **`run.bat`** in the project root, or run:
```bat
run.bat
```

### Option 2: PowerShell (`run.ps1`)
```powershell
.\run.ps1              # Launch Backend + Frontend + open browser
.\run.ps1 -NoBrowser   # Launch servers without opening browser
.\run.ps1 -Build       # Run full production TypeScript & Vite build
.\run.ps1 -Test        # Run backend + frontend automated test suites
```

### Option 3: npm Shortcut
```bash
npm start
```

### Option 4: macOS / Linux (`run.sh`)
```bash
chmod +x run.sh
./run.sh
```

> **Live Local URLs:**
> - **Frontend UI:** `http://localhost:5173`
> - **Backend API:** `http://localhost:5000`
> - **Health Check:** `http://localhost:5000/api/health`

---

## ⚙️ Manual Setup & Environment Configuration

### Prerequisites
- Node.js **20+** and npm **10+**
- MongoDB Atlas connection string
- Google Gemini API key
- Groq API key (for Whisper Large V3 Turbo STT)

### 1. Clone the Repository
```bash
git clone https://github.com/manishvenki/DataPilot_AI_.git
cd DataPilot_AI_
```

### 2. Configure `backend/.env`
Copy `.env.example` to `backend/.env` and fill in your credentials (**never commit `backend/.env`**):

```env
# Primary AI Provider (Google Gemini)
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite

# Secondary AI & Speech-to-Text Provider (Groq / Whisper)
GROQ_API_KEY=your_groq_api_key
GROQ_WHISPER_MODEL=whisper-large-v3-turbo
GROQ_CHAT_MODEL=openai/gpt-oss-20b

# Optional External TTS Model Path (Browser SpeechSynthesis used by default)
PIPER_VOICE_MODEL_PATH=./models/en_US-lessac-medium.onnx

# MongoDB Atlas Connection String
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/<db>?retryWrites=true&w=majority

# Security & Authentication
JWT_SECRET=change-me-to-a-strong-random-secret-at-least-32-chars
JWT_EXPIRES_IN=7d

# Server Configuration
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MAX_FILE_SIZE_MB=25
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=300
```

### 3. Install, Seed & Run
```bash
npm --prefix backend install
npm --prefix frontend install
npm run seed:samples     # Creates sample Excel, CSV & template files in sample-data/

# Terminal 1
npm run dev:backend

# Terminal 2
npm run dev:frontend
```

---

## 📁 Project Structure

```text
DataPilot_AI_/
├── run.bat                      # Windows double-click one-click launcher
├── run.ps1                      # PowerShell launcher (-Build, -Test, -NoBrowser)
├── run.sh                       # macOS / Linux launcher
├── .env.example                 # Clean environment template (no secrets)
├── package.json                 # Root helper scripts
├── docs/
│   └── screenshots/             # Live screenshots embedded in this README
├── sample-data/                 # Property registration assessment & template files
│   ├── property_registration_assessment.xlsx
│   ├── property_registration_assessment.csv
│   └── column_only_template.csv
├── backend/                     # Node.js + Express + TypeScript + Mongoose
│   └── src/
│       ├── config/              # Zod env validation & MongoDB Atlas connector
│       ├── models/              # 13 MongoDB collections
│       ├── middleware/          # JWT auth, rate limiter, multer upload, error handler
│       ├── services/            # Parser, Schema, Scanner, Analytics, Generator, Export
│       │   └── ai/              # Provider-independent AI, Gemini, Groq Whisper, MAYA analyst
│       ├── routes/              # REST API routes (auth, datasets, scans, dashboards, generate, assistant, history)
│       ├── scripts/             # Sample dataset generator & service verification
│       └── tests/               # Unit tests + live API integration tests
└── frontend/                    # React 19 + TypeScript + Vite + Tailwind CSS
    └── src/
        ├── i18n/                # 9-language UI localization
        ├── lib/                 # Typed Axios API client & modular TTS adapter
        ├── contexts/            # AppContext (auth, active dataset, language, notifications)
        ├── components/          # Layout, DataGrid, DynamicChart, SchemaReviewModal, ConfirmDialog
        ├── pages/               # Overview, Data Workspace, Generate Data, Ask MAYA, History & Reports
        └── tests/               # Frontend Vitest suite
```

---

## 🔌 REST API Reference

| Module | Endpoint | Purpose |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Service status & MongoDB Atlas connection state |
| **Auth** | `POST /api/auth/session` · `/login` · `/register` · `GET /me` | Workspace session, JWT login, registration, preferences |
| **Datasets** | `POST /api/datasets/preview` · `/commit` · `/upload` | File parsing, schema review, chunked MongoDB import |
| **Records** | `GET/POST /api/datasets/:id/records` · `PATCH/DELETE /:recordId` | Paginated search, sort, filter, inline edit, insert, delete |
| **Versions & Export** | `GET /:id/versions/compare` · `POST /:id/export` | Version delta comparison; safe CSV/XLSX/JSON export |
| **Scanner** | `POST /api/scans/:datasetId` · `POST /api/scans/:scanId/apply` | Data quality scan & non-destructive fix version creation |
| **Dashboards** | `GET /api/dashboards/:datasetId` · `POST /:datasetId/snapshot` | Live dynamic KPIs/charts & snapshot export |
| **Generate** | `POST /api/generate/analyze-columns` · `/column-only` · `/from-existing` | Schema detection & batched synthetic record generation |
| **Gen Jobs** | `POST /api/generate/jobs/:id/save` · `/regenerate-invalid` · `/cancel` | Persist synthetic versions, repair invalid rows, cancel jobs |
| **Assistant** | `POST /api/assistant/chat` · `/report` | Grounded Dataset Mode, Global Mode & executive reports |
| **Voice & i18n** | `POST /api/assistant/voice/transcribe` · `/translate` | Groq Whisper STT & 9-language translation |
| **History** | `GET /api/history` | Unified history feed across all 13 collections |

---

## ✅ Automated Testing & Build Verification

```bash
npm run build   # TypeScript + Vite production build
npm run test    # Run backend & frontend Vitest suites
```

| Suite | Coverage | Status |
| :--- | :--- | :---: |
| `backend/src/tests/coreEngines.test.ts` | Multi-row/merged header parsing, duplicate disambiguation, `Amil Testing` exclusion, schema inference, quality scanning, payment mismatches, formula sanitization, PII masking & stripping | **7 / 7 Passed** |
| `backend/src/tests/liveApiIntegration.test.ts` | Live MongoDB Atlas CRUD, full upload → scan → v2 fix → dashboard → live Gemini Q&A → Global Mode → Tamil & Latin translation → CSV export → Workflow A synthetic generation → live Groq Whisper availability | **4 / 4 Passed** |
| `frontend/src/tests/frontend.test.tsx` | All 9 UI languages, provider-independent TTS adapter swap/replay, destructive `ConfirmDialog` safeguards | **3 / 3 Passed** |
| Production Builds | `backend` (`tsc`) & `frontend` (`tsc -b && vite build`) | **0 Errors** |

---

## 🎯 Assessment Demonstration Flow

1. Launch MAYA using `run.bat`, `.\run.ps1`, or `./run.sh` and open `http://localhost:5173`.
2. Go to **Data Workspace** and upload `sample-data/property_registration_assessment.xlsx` (or any custom dataset).
3. Inspect the **Schema Review** modal — verify merged headers, duplicate label disambiguation, and excluded testing/empty columns — then click **Confirm & Import**.
4. Click **Scan Data Quality** to inspect missing cells, duplicates, invalid formats, and payment mismatches; approve fixes to create **Version 2** without altering Version 1.
5. Open **Overview** to explore live KPIs, dynamic Recharts visualizations, filters, and export a dashboard report.
6. Go to **Generate Data → Workflow A**, upload `sample-data/column_only_template.csv` (or click *Load Example Template*), generate **100 synthetic records**, edit a record inline, save to MongoDB Atlas, and download CSV/Excel.
7. Open **Ask MAYA** → ask *"How many columns are available?"*, *"Find all missing values"*, and *"Show payment status distribution chart"*.
8. Click the **Microphone** icon to ask a voice question (transcribed via Groq Whisper Large V3 Turbo) and hear the spoken answer with stop/replay controls.
9. Switch language from the top bar (e.g., **Tamil**, **Hindi**, **Latin**, **Spanish**, **Russian**) to verify localized UI and AI responses.
10. Open **History & Reports** to compare dataset versions, view scan/generation history, translate reports, and reopen past datasets or conversations.

---

<div align="center">

**Built with precision for enterprise analytics.**
*Product Identity: MAYA – AI DataPilot*

</div>
