# PrepTech CS — Local-First AI Exam Prep & Interactive Study App

A full-stack, local-first AI study workbench tailored for Computer Science university exams (**AKTU / MCA**) and competitive exams (**UGC NET CS**), powered by **Gemini 2.5 Flash** (`@google/genai`), **Express**, **lowdb**, **React**, **Vite**, and **Tailwind CSS**.

## Project Structure

```text
Prep_Tech/
├── client/          # React + TypeScript + Vite + Tailwind CSS + Lucide + react-markdown
└── server/          # Node.js + Express + Multer + @google/genai + lowdb JSON persistence
    ├── .env.example
    └── src/
```

## Prerequisites

- **Node.js** 18+ (tested with Node 26)
- A **Google Gemini API Key** from Google AI Studio

## Setup & Run Instructions

### 1. Configure the Backend (`/server`)

```bash
cd server
npm install
```

Copy `.env.example` to `.env` (or edit `server/.env`) and add your Gemini API key:

```env
GEMINI_API_KEY=your_actual_gemini_api_key
PORT=5000
```

Start the backend server:

```bash
npm run dev
```

The API server runs at `http://localhost:5000`.

### 2. Configure & Run the Frontend (`/client`)

Open a second terminal:

```bash
cd client
npm install
npm run dev
```

The Vite dev server runs at `http://localhost:5173` and proxies `/api/*` requests to `http://localhost:5000`.

### 3. Production Build Check

```bash
cd client
npm run build
```

## Key Features

- **Smart PDF Ingestion (`POST /api/upload`):** Uploads PDFs through the Gemini File API (`ai.files.upload`) and automatically deletes the remote file after processing. Uses Structured Outputs (`responseSchema`) to auto-classify documents into:
  - **MCQ Paper:** Extracts MCQs verbatim with syntax-highlighted code blocks, exact `correctOptionIndex`, and `shortExplanation`.
  - **Subjective Paper:** Extracts descriptive questions with `modelAnswer` and grading `rubricPoints`.
  - **Lecture Notes / Chapter:** Generates exam-oriented MCQs and Subjective questions strictly grounded in the document.
- **Interactive MCQ Practice Arena:** Instant **Green** (`bg-emerald-500/20 border-emerald-500`) / **Red** (`bg-rose-500/20 border-rose-500`) option feedback and immediate explanation reveal.
- **Subjective Writing & AI Grading (`POST /api/evaluate-subjective`):** Multi-line editor with word/character counter, score out of 10, missing keywords, misconceptions, critique, and collapsible model answer.
- **Highlight-to-Ask Floating Popover + Persistent AI Tutor Drawer (`POST /api/ask-ai`):** Select any text inside a question or explanation to trigger the floating **✨ Ask Gemini** popover and attach context directly into the AI Tutor Drawer.
- **Local Persistence & Review Queue (`GET /api/progress`, `POST /api/progress/update`):** Persists sessions, answers, bookmarks, topic mastery, and a **Practice Weak / Wrong Questions** queue in `server/data/db.json`.

---

## Split Deployment Guide (Vercel/Netlify + Render/Railway)

### 1. Deploy Backend (`/server`) on Render or Railway

1. Create a new **Web Service** connected to `https://github.com/Priyanshu2068/Prep_Tech.git`.
2. Set **Root Directory** to `server` (or use `render.yaml` Blueprint on Render).
3. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
4. Add Environment Variables:
   - `GEMINI_API_KEY`: Your Google Gemini API key
   - `CLIENT_ORIGIN`: Your deployed frontend URL (e.g. `https://prep-tech.vercel.app`) — leave blank initially and update once frontend is deployed
   - *(Optional)* Attach a persistent disk/volume (e.g. `/var/data`) and set `DATA_DIR=/var/data` so `db.json` survives redeploys.
5. Verify `<backend-url>/api/health` returns `{ "ok": true, "hasApiKey": true, "model": "gemini-2.5-flash" }`.

### 2. Deploy Frontend (`/client`) on Vercel or Netlify

1. Import the same GitHub repository on **Vercel** or **Netlify**.
2. Set **Root Directory** to `client`.
3. Set **Build Command** to `npm run build` and **Output Directory** to `dist`.
4. Add Environment Variable:
   - `VITE_API_URL`: Your deployed backend URL without a trailing slash (e.g. `https://preptech-cs-api.onrender.com`)
5. Deploy, then copy your frontend URL into `CLIENT_ORIGIN` on the backend service.
