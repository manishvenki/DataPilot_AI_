<div align="center">

# MAYA – AI DataPilot

**Transform raw datasets into intelligent insights with AI.**

[![React](https://img.shields.io/badge/Frontend-React_19-61DAFB?style=flat-square&logo=react&logoColor=000)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/Language-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=fff)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Build-Vite-646CFF?style=flat-square&logo=vite&logoColor=fff)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Styling-Tailwind_CSS-38B2AC?style=flat-square&logo=tailwind-css&logoColor=fff)](https://tailwindcss.com/)
[![Node.js](https://img.shields.io/badge/Backend-Node.js_+_Express-339933?style=flat-square&logo=node.js&logoColor=fff)](https://nodejs.org/)
[![MongoDB Atlas](https://img.shields.io/badge/Database-MongoDB_Atlas-47A248?style=flat-square&logo=mongodb&logoColor=fff)](https://www.mongodb.com/atlas)
[![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-D6A84B?style=flat-square&logo=googlegemini&logoColor=000)](https://ai.google.dev/)
[![Groq Whisper](https://img.shields.io/badge/Voice_STT-Groq_Whisper-F55036?style=flat-square)](https://groq.com/)

Upload arbitrary datasets, inspect detected schemas, scan data quality without overwriting originals, generate privacy-safe synthetic records, build dynamic dashboards, and ask questions by text or voice across **9 languages**.

[Live Demo](https://maya-ai-datapilot.vercel.app) · [Overview](#overview) · [Features](#key-features) · [Screenshots](#application-screenshots) · [Architecture](#architecture) · [Installation](#installation-guide) · [Deployment](#vercel-production-deployment) · [Testing](#testing)

</div>

> **Live Production URL:** [https://maya-ai-datapilot.vercel.app](https://maya-ai-datapilot.vercel.app)  
> **Health Endpoint:** [https://maya-ai-datapilot.vercel.app/api/health](https://maya-ai-datapilot.vercel.app/api/health)

---

## Overview

**MAYA – AI DataPilot** is a full-stack enterprise data analytics and synthetic data platform built to handle real-world, messy spreadsheets and structured datasets without hardcoding fixed column layouts.

Whether a file arrives with multi-row merged Excel headers, duplicate column names, inconsistent formatting, blank columns, or personal contact fields, MAYA detects the schema dynamically, computes verified analytics directly from persisted records, tracks non-destructive versions, and lets users interact naturally through text or multilingual voice.

---

## Key Features

| Area | Capabilities |
| :--- | :--- |
| **Dynamic Schema Detection** | Imports `CSV`, `XLSX`, `XLS`, and `JSON` files with automatic multi-row/merged Excel header parsing, duplicate column disambiguation, data type inference, and automatic exclusion of empty or flagged testing columns. |
| **Data Workspace** | Interactive spreadsheet grid with search, sorting, column filtering, column visibility toggles, inline row editing, version switching, and explicit delete confirmation dialogs. |
| **Data Quality Scanning** | Audits missing values, null placeholders, duplicate rows and identifiers, invalid emails/phones/dates, numeric outliers, inconsistent category casing, and payment calculation mismatches. Approved fixes always create a new version while keeping the original intact. |
| **Synthetic Data Generation** | Generates schema-validated synthetic records from column-only templates or from existing dataset patterns without copying personal contact data. Supports inline preview editing, invalid-row regeneration, CSV/Excel download, and dynamic direct-record insertion forms. |
| **Automatic Dashboards** | Computes KPIs (total records, active columns, missing values, duplicates, completeness percentage, valid rows), numeric field summaries, and dynamic Recharts visualizations with record-source, dimension, date-range, and chart-group filters. |
| **Ask MAYA AI Analyst** | Conversational analyst grounded on verified backend calculations (never inventing statistics), with explicit **Active Dataset Mode** vs **Global Knowledge Mode**, inline charts, and on-demand executive summary reports. |
| **Multilingual & Voice Interaction** | Full text, speech recognition (**Groq Whisper**), translation, and spoken output across **9 languages**: English (`en-US`), Tamil (`ta-IN`), Telugu (`te-IN`), Hindi (`hi-IN`), Malayalam (`ml-IN`), Chinese (`zh-CN`), Latin (`la`), Spanish (`es-ES`), and Russian (`ru-RU`). |
| **History & Exports** | Centralized history across datasets, version deltas, synthetic generation jobs, quality scan reports, dashboard snapshots, saved conversations, translated reports, and activity logs. Exports safe CSV, Excel, and JSON files with optional sensitive-data masking. |

---

## Application Screenshots

All screenshots below are captured directly from the live **MAYA – AI DataPilot** application connected to MongoDB Atlas, Google Gemini, and Groq Whisper.

### Intelligence Overview Dashboard
Live KPIs and dynamic visualizations computed directly from active dataset records.

![Overview Dashboard](docs/screenshots/01-overview-dashboard.png)

### Extended Analytics & Visualizations
Chart types selected automatically based on detected column types and distributions.

![Overview Analytics](docs/screenshots/02-overview-analytics.png)

### Data Workspace
Drag-and-drop dataset upload, version selector, column controls, inline editing, and sensitive-data masking on export.

![Data Workspace](docs/screenshots/03-data-workspace.png)

### Data Quality Scanner
Automated anomaly, duplicate, missing-value, and formula mismatch auditing with non-destructive versioned corrections.

![Data Quality Scanner](docs/screenshots/04-data-quality-scanner.png)

### Synthetic Data Generation
Generate schema-validated synthetic records from templates, augment datasets safely, or insert records through a dynamic form.

![Generate Data](docs/screenshots/05-generate-data.png)

### Ask MAYA — AI Analyst & Voice
Grounded dataset Q&A, inline charts, speech input, voice availability status, replay/stop controls, and message translation.

![Ask MAYA Assistant](docs/screenshots/06-ask-maya-assistant.png)

### Multilingual Voice Interface
Language switching immediately updates UI labels, AI response language, speech recognition locale, and voice playback without refreshing.

![Multilingual Voice Interface](docs/screenshots/08-multilingual-voice.png)

### History & Reports
Audit dataset versions, compare record deltas, reopen saved conversations, translate reports, and review activity logs.

![History and Reports](docs/screenshots/07-history-reports.png)

---

## Supported Languages & Voice Pipeline

MAYA uses a centralized language configuration across both frontend and backend:

| Language | Code | Locale | Text & Translation | Speech Recognition (STT) | Voice Synthesis (TTS) |
| :--- | :---: | :---: | :---: | :---: | :--- |
| English | `en` | `en-US` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Tamil (`தமிழ்`) | `ta` | `ta-IN` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Telugu (`తెలుగు`) | `te` | `te-IN` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Hindi (`हिन्दी`) | `hi` | `hi-IN` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Malayalam (`മലയാളം`) | `ml` | `ml-IN` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Chinese (`中文`) | `zh` | `zh-CN` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Latin (`Latina`) | `la` | `la` | Supported | Groq Whisper (auto-detect) | Neural TTS first / Browser fallback |
| Spanish (`Español`) | `es` | `es-ES` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |
| Russian (`Русский`) | `ru` | `ru-RU` | Supported | Groq Whisper | Browser Voice / Neural TTS fallback |

**Voice Fallback Behaviour:** When a device does not have a compatible browser voice installed for a regional language or Latin, MAYA **never silently falls back to English**. Instead, it routes synthesis through the backend neural TTS adapter (Google Gemini TTS, returned as standard WAV audio) and displays transparent voice availability status and friendly notices if unavailable.

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, TanStack Table, Axios, Lucide Icons |
| **Visualization** | Recharts |
| **Backend** | Node.js, Express, TypeScript, Zod, Mongoose, Multer, JWT (`jsonwebtoken`), `bcryptjs`, Helmet, CORS, `express-rate-limit`, `csv-parse`, `xlsx` |
| **AI & Speech** | Google Gemini API (`@google/genai`), Groq API (`groq-sdk`), Whisper (`whisper-large-v3-turbo`), Browser Web SpeechSynthesis + Gemini Neural TTS fallback |
| **Database** | MongoDB Atlas |
| **Testing** | Vitest, Supertest, React Testing Library, jsdom |

---

## Architecture

```mermaid
flowchart LR
    U["User\n(Text / Voice)"]
    FE["React 19 Frontend\n(Vite + Tailwind + Recharts)"]
    TTS_B["Browser SpeechSynthesis\n(Strict Locale Matching)"]
    BE["Express + TypeScript API\n(Auth · Validation · Rate Limit)"]
    CORE["Analytics & Data Engines\n(Parser · Schema · Scanner · Generator · Export)"]
    GEM["Google Gemini API\n(Reasoning · Translation · Neural TTS)"]
    GRQ["Groq API\n(Whisper STT · Fallback LLM)"]
    DB[("MongoDB Atlas")]

    U <--> FE
    FE <--> TTS_B
    FE <-->|"REST JSON / Audio WAV"| BE
    BE <--> CORE
    CORE <--> DB
    BE <--> GEM
    BE <--> GRQ
```

**End-to-End Multilingual Voice Flow:**
`User Speaks` → `Groq Whisper Transcription (original language preserved)` → `Editable Preview` → `Backend Analytics Computation` → `Google Gemini (active language & locale enforced)` → `Strict-Locale Browser Voice or Backend Neural WAV TTS` → `Audio Playback + Matching Chat Response`

---

## Installation Guide

### Prerequisites
- **Node.js** 20+ and **npm** 10+
- **MongoDB Atlas** database URI
- **Google Gemini API key**
- **Groq API key** (for Whisper speech recognition)

### 1. Clone the Repository
```bash
git clone https://github.com/manishvenki/DataPilot_AI_.git
cd DataPilot_AI_
```

### 2. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 3. Configure Environment Variables
Copy `.env.example` to `backend/.env` and fill in your credentials (see [Environment Configuration](#environment-configuration)).

### 4. Seed Sample Datasets (Optional)
```bash
npm run seed:samples
```

### 5. Start the Application

**Option A — Run Backend & Frontend in Separate Terminals:**
```bash
# Terminal 1 (Backend on http://localhost:5000)
npm run dev:backend

# Terminal 2 (Frontend on http://localhost:5173)
npm run dev:frontend
```

**Option B — Launcher Scripts:**
- Windows: double-click `run.bat` or run `npm start`
- PowerShell: `.\run.ps1` (supports `-NoBrowser`, `-Build`, `-Test`)
- macOS / Linux: `chmod +x run.sh && ./run.sh`

### 6. Open Locally
- Application UI: `http://localhost:5173`
- API Health Check: `http://localhost:5000/api/health`

---

## Environment Configuration

Copy `.env.example` to `backend/.env` and supply real values locally. Never commit `.env` files to version control.

| Variable | Description | Example / Default |
| :--- | :--- | :--- |
| `GEMINI_API_KEY` | Google Gemini API key for reasoning, translation, and neural TTS fallback | *(required)* |
| `GEMINI_MODEL` | Primary Gemini model for analytical responses | `gemini-2.5-flash` |
| `GEMINI_TTS_MODEL` | Gemini TTS model used when browser lacks a compatible regional voice | `gemini-2.5-flash-preview-tts` |
| `GEMINI_TTS_VOICE` | Default prebuilt neural voice name | `Kore` |
| `EXTERNAL_TTS_PROVIDER` | Backend TTS fallback adapter (`gemini` or `none`) | `gemini` |
| `GROQ_API_KEY` | Groq API key for Whisper speech-to-text and fallback text inference | *(required for voice)* |
| `GROQ_WHISPER_MODEL` | Whisper model identifier | `whisper-large-v3-turbo` |
| `GROQ_CHAT_MODEL` | Fallback Groq chat model | `openai/gpt-oss-20b` |
| `MONGODB_URI` | MongoDB Atlas connection string | *(required)* |
| `JWT_SECRET` | Strong secret for signing session tokens (min 16 characters; 32+ recommended) | *(required in production)* |
| `JWT_EXPIRES_IN` | Token lifetime | `7d` |
| `PORT` | Backend server port | `5000` |
| `NODE_ENV` | Runtime mode (`development`, `production`, `test`) | `development` |
| `CLIENT_URL` | Allowed frontend origin(s) for CORS | `http://localhost:5173` |
| `MAX_FILE_SIZE_MB` | Maximum dataset upload size | `25` |
| `RATE_LIMIT_WINDOW_MS` | API rate-limit window in milliseconds | `900000` |
| `RATE_LIMIT_MAX_REQUESTS` | Maximum requests per window | `300` |

> `.gitignore` excludes `.env`, `.env.local`, `backend/.env`, `frontend/.env`, `node_modules/`, `dist/`, and `*.tsbuildinfo`.

---

## Application Workflow

1. **Upload Datasets** — Drop a `CSV`, `XLSX`, `XLS`, or `JSON` file in **Data Workspace** and review detected columns before importing.
2. **Scan Columns & Quality** — Run the quality scanner to detect missing cells, duplicates, invalid formats, outliers, and calculation mismatches; approve fixes into a new version without altering the original.
3. **Generate Synthetic Records** — Supply column names/templates or learn safe non-personal patterns from an existing dataset to produce validated synthetic rows.
4. **Insert Records** — Add individual rows through the dynamically generated typed form matching your active schema.
5. **Explore Dashboards** — View live KPIs, numeric summaries, and Recharts visualizations with cross-filters on **Overview**.
6. **Ask MAYA** — Query your dataset (grounded mode) or general analytics topics (global mode), and generate executive summary reports.
7. **Use Multilingual Voice** — Select any of the 9 supported languages, record questions with the microphone, review transcriptions, and listen to spoken responses in the matching language with stop and replay controls.
8. **Review History & Export** — Compare dataset versions, inspect scan/generation/activity logs, translate reports, and export CSV, Excel, or JSON files.

---

## Data Privacy and Security

- **Server-Side API Keys:** Gemini, Groq, and database credentials stay exclusively in backend environment variables and are never exposed to the browser or client bundles.
- **Original vs. Synthetic Separation:** Every record tracks its origin (`original`, `synthetic`, or `manual`). Synthetic generation strips personal contact fields before learning statistical patterns.
- **Sensitive Data Protection:** Export supports optional masking of sensitive columns (e.g., emails and phone numbers), and spreadsheet formula injection characters are neutralized during CSV/Excel exports.
- **API Hardening:** Startup environment validation (Zod), JWT authentication, Helmet security headers, strict CORS allowlisting, rate limiting, upload size/type checks, and sanitized error responses.
- **Destructive Action Safeguards:** Deleting records or datasets requires explicit confirmation dialogs.

---

## Vercel Production Deployment

MAYA – AI DataPilot is deployed as a unified Vercel monorepo:

- **Frontend:** React 19 + Vite static bundle served from `frontend/dist` with SPA routing fallback.
- **Backend:** Express API adapted for Vercel Serverless Functions via `api/index.mjs` (compiled from `backend/src/` to `backend/dist/`).
- **Stateless Serverless Persistence:** Cached Mongoose connection pooling (`globalThis`), MongoDB TTL collection (`UploadPreviews`, 30-minute auto-expiry) for preview-to-commit uploads, MongoDB-backed generation job cancellation, and in-memory `multer` upload handling.
- **Upload Limit Note:** Local Express supports up to `25 MB` uploads (`MAX_FILE_SIZE_MB=25`). On Vercel serverless functions, uploads are capped at `4.2 MB` to fit Vercel's request body limit.

To deploy your own instance:
1. Connect this repository in Vercel (root directory `.`).
2. `vercel.json` automatically configures install, build (`backend` + `frontend` + devDependency pruning), `/api/*` routing, SPA fallback, and security headers.
3. Add all variables from `.env.example` under **Vercel Project Settings → Environment Variables** (`NODE_ENV=production`, `CLIENT_URL=https://<your-domain>`).

---

## Testing

Run the production builds and automated test suites from the project root:

```bash
npm run build   # Backend TypeScript (tsc) + Frontend TypeScript & Vite build
npm run test    # Backend (Vitest + Supertest) + Frontend (Vitest + Testing Library)
```

| Test Suite | Scope | Verified Result |
| :--- | :--- | :---: |
| `backend/src/tests/coreEngines.test.ts` | Header parsing, duplicate disambiguation, schema inference, quality scanning, analytics, formula sanitization, PII masking/stripping | 7 / 7 passed |
| `backend/src/tests/multilingualVoice.test.ts` | 9-language config & locales, strict multilingual instructions, PCM-to-WAV encoding, Unicode speech sanitization, TTS status & validation | 5 / 5 passed |
| `backend/src/tests/liveApiIntegration.test.ts` | Live MongoDB Atlas CRUD, upload → scan → versioned fix → dashboard → Gemini Q&A → translation → CSV export → synthetic generation → Groq Whisper check | 4 / 4 passed |
| `frontend/src/tests/frontend.test.tsx` | All 9 language locales & UI translations, strict non-English voice matching (no English fallback), Unicode speech cleanup, TTS adapter, `ConfirmDialog` | 6 / 6 passed |
| Live Multilingual Voice Round-Trip | Gemini Text → Gemini Neural TTS (WAV) → Groq Whisper STT across all 9 languages (`en`, `ta`, `te`, `hi`, `ml`, `zh`, `la`, `es`, `ru`) | 9 / 9 passed |

---

## Future Improvements

- Optional offline/on-premise TTS engine integration (e.g., Piper voice models) for air-gapped deployments.
- Streaming token and audio responses for lower perceived latency on long answers.
- Role-based team workspaces and collaborative dataset annotations.
- Automated scheduled data quality scans with alert rules.
- Frontend code splitting to reduce initial JavaScript bundle size.

---

## Author and Credits

- **Repository:** [github.com/manishvenki/DataPilot_AI_](https://github.com/manishvenki/DataPilot_AI_)
- **Maintainer:** `manishvenki`
- **Product Identity:** MAYA – AI DataPilot
