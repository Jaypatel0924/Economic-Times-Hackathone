# 🤖 Autonomous Enterprise Agents

A multi-agent AI system that automates enterprise workflows using LLM (via OpenRouter API).

---

## 📁 Project Structure

```
enterprise-agents/
├── backend/
│   ├── agents/
│   │   ├── orchestratorAgent.js   ← Controls 6-step workflow
│   │   ├── meetingAgent.js        ← Transcript → Tasks via LLM
│   │   ├── onboardingAgent.js     ← Auto new-hire onboarding
│   │   ├── slaAgent.js            ← SLA breach detection + reassign
│   │   └── errorHandlingAgent.js  ← Retry (×2) + escalation
│   ├── services/
│   │   ├── llmService.js          ← OpenRouter API calls
│   │   ├── taskService.js         ← Task CRUD
│   │   ├── loggerService.js       ← Agent activity logging
│   │   └── communicationService.js← Email + Calendar simulation
│   ├── models/
│   │   └── index.js               ← User, Task, Log schemas
│   ├── routes/
│   │   └── index.js               ← All REST API routes
│   ├── server.js                  ← Express entry point
│   ├── .env.example
│   └── package.json
│
└── frontend/
    ├── public/index.html
    ├── src/
    │   ├── pages/
    │   │   ├── Dashboard.js       ← Metrics overview
    │   │   ├── WorkflowPage.js    ← Full 6-step workflow
    │   │   ├── MeetingPage.js     ← Meeting agent UI
    │   │   ├── OnboardingPage.js  ← Onboarding agent UI
    │   │   ├── SLAPage.js         ← SLA monitor UI
    │   │   └── LogsPage.js        ← Agent logs viewer
    │   ├── utils/api.js
    │   ├── App.js
    │   ├── App.css
    │   └── index.js
    └── package.json
```

---

## 🚀 Setup Instructions

### Prerequisites
- Node.js v18+
- MongoDB (local or Atlas)
- OpenRouter API key → https://openrouter.ai

---

### 1. Clone / extract the project

```bash
cd enterprise-agents
```

---

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Create environment file
cp .env.example .env

# Edit .env and add your keys:
#   OPENROUTER_API_KEY=your_key_here
#   MONGODB_URI=mongodb://localhost:27017/enterprise_agents

# Start the server
npm run dev
# or: npm start
```

Backend runs on: **http://localhost:5000**

---

### 3. Frontend Setup

```bash
cd ../frontend

# Install dependencies
npm install

# Start React app
npm start
```

Frontend runs on: **http://localhost:3000**

---

## 🎯 Demo Flow (For Judges)

### Option A — Full Automated Workflow
1. Go to **Full Workflow** tab
2. Click "Load Demo Transcript"
3. Enable "Include Employee" toggle
4. Click **"Launch Autonomous Workflow"**
5. Watch all 6 steps execute with live animation
6. Check **Agent Logs** to see retries, escalations, LLM calls

### Option B — Step by Step
1. **Meeting Agent** → paste transcript → extract tasks (watch retry logic)
2. **Onboarding** → fill employee form → see accounts, emails, meetings
3. **SLA Monitor** → click "Seed Overdue Tasks" → run SLA check → see auto-reassignment
4. **Agent Logs** → filter by RETRY/ESCALATED to see error handling

---

## 🔌 API Endpoints

| Method | Endpoint                | Description              |
|--------|------------------------|--------------------------|
| POST   | /api/workflow/run       | Full 6-step workflow     |
| POST   | /api/meeting/process    | Meeting Agent only       |
| POST   | /api/onboarding/start   | Onboarding Agent only    |
| POST   | /api/sla/check          | SLA Agent only           |
| GET    | /api/tasks              | List all tasks           |
| PATCH  | /api/tasks/:id          | Update task              |
| POST   | /api/tasks/seed-overdue | Create demo overdue tasks|
| GET    | /api/logs               | Agent activity logs      |
| GET    | /api/metrics            | System metrics           |

---

## 🧪 Error Simulation

Set `ERROR_PROBABILITY=0.3` in `.env` (default) to inject 30% random failures.

The ErrorHandlingAgent will:
1. Catch the failure
2. Retry up to 2 times (with exponential backoff)
3. Escalate if all retries fail
4. Log everything to the Agent Logs

---

## 🗄️ MongoDB Collections

- **users** — onboarded employees
- **tasks** — extracted + managed tasks
- **logs** — agent activity trail (every action logged)

---

## ⚙️ Environment Variables

| Variable             | Required | Description                     |
|---------------------|----------|---------------------------------|
| PORT                | No       | Server port (default: 5000)     |
| MONGODB_URI         | Yes      | MongoDB connection string        |
| OPENROUTER_API_KEY  | Yes      | OpenRouter API key               |
| OPENROUTER_MODEL    | No       | Model to use (default: llama-3.1-8b)|
| ERROR_PROBABILITY   | No       | Failure rate 0.0–1.0 (default 0.3)|
| FRONTEND_URL        | No       | CORS origin (default: localhost:3000)|
