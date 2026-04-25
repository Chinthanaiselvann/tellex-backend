# Tellex AI — Backend

Express.js + MongoDB Atlas + JWT authentication backend for the Tellex AI frontend.

---

## Folder Structure

```
tellex-backend/
├── server.js              ← Entry point (run this)
├── package.json
├── .env.example           ← Copy to .env and fill in values
├── .gitignore
├── config/
│   └── db.js              ← MongoDB connection
├── middleware/
│   └── auth.js            ← JWT verification
├── models/
│   ├── User.js            ← User schema (bcrypt passwords)
│   ├── Message.js         ← Chat messages
│   ├── Session.js         ← Chat sessions
│   └── Analytics.js       ← Daily usage stats
└── routes/
    ├── auth.js            ← Register, Login, Profile
    ├── chat.js            ← Send message, sessions, feedback
    └── analytics.js       ← Usage dashboard data
```

---

## Quick Start (Local)

### 1. Copy the env file
```bash
cp .env.example .env
```
Fill in your MongoDB URI and JWT secret (see below).

### 2. Install dependencies
```bash
npm install
```

### 3. Start in dev mode
```bash
npm run dev
```
You should see:
```
✅  MongoDB connected → cluster0.xxxxx.mongodb.net
🚀  Tellex AI Backend running on http://localhost:3001
```

### 4. Test the server
Open in browser: `http://localhost:3001/health`
Expected response:
```json
{ "status": "ok", "db": "connected", ... }
```

---

## MongoDB Atlas Setup (5 minutes, free)

1. Go to https://cloud.mongodb.com → **Sign Up free**
2. **Build a Database** → **FREE M0 Sandbox** → Create
3. Create a database user:
   - Username: `tellexadmin`
   - Password: something strong
4. **Network Access** → Add IP → **Allow Access from Anywhere** (0.0.0.0/0)
5. **Connect** → **Drivers** → Node.js → copy the connection string
6. Paste into `.env` as `MONGODB_URI`, replacing `<password>` with your password

---

## .env Reference

| Variable | Description |
|----------|-------------|
| `MONGODB_URI` | Your Atlas connection string |
| `JWT_SECRET` | Any long random string (change this!) |
| `N8N_WEBHOOK_URL` | Your n8n chat webhook URL |
| `PORT` | Server port (default: 3001) |
| `FRONTEND_URL` | Your frontend URL (for CORS) |

---

## API Endpoints

| Method | URL | Auth? | Description |
|--------|-----|-------|-------------|
| POST | `/api/auth/register` | No | Create account |
| POST | `/api/auth/login` | No | Login, returns JWT |
| GET | `/api/auth/me` | Yes | Get current user |
| PATCH | `/api/auth/settings` | Yes | Save theme/prompt settings |
| POST | `/api/chat` | Yes | Send message (proxied to n8n) |
| POST | `/api/chat` | Yes | Send message with file (multipart) |
| GET | `/api/chat/sessions` | Yes | List all sessions |
| GET | `/api/chat/sessions/:id/messages` | Yes | Load session messages |
| DELETE | `/api/chat/sessions/:id` | Yes | Delete session + messages |
| POST | `/api/chat/feedback` | Yes | Save 👍/👎 on a message |
| GET | `/api/analytics` | Yes | 7-day usage stats + charts |
| GET | `/api/analytics/ping` | No | Health check for status pill |
| GET | `/health` | No | Full server health check |

---

## Deploy to Render (free)

### Push to GitHub
```bash
git init
git add .
git commit -m "Tellex AI Backend v1.0"
# Create a repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/tellex-backend.git
git push -u origin main
```

### Create Web Service on Render
1. Go to https://render.com → **New +** → **Web Service**
2. Connect GitHub → select your repo
3. Settings:
   - **Name:** `tellex-backend`
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `node server.js`
4. **Environment Variables** — add all from your `.env`:
   - `MONGODB_URI`
   - `JWT_SECRET`
   - `N8N_WEBHOOK_URL` (your deployed n8n URL)
   - `FRONTEND_URL` (your deployed frontend URL)
   - `NODE_ENV` = `production`
5. **Create Web Service** → wait ~2 min → get URL like `https://tellex-backend.onrender.com`

### Update frontend
In Tellex AI → Settings (⚙) → Backend URL = `https://tellex-backend.onrender.com`

---

## How It Connects to n8n

Every POST to `/api/chat` does:
1. Verify JWT token
2. Save user message to MongoDB
3. Forward the request to your **n8n webhook** (`N8N_WEBHOOK_URL`)
4. n8n processes it with Gemini AI + your agents
5. Response is saved to MongoDB as an AI message
6. Response is returned to the frontend

If n8n is unreachable, the API returns a friendly error message that displays in the chat.

---

## Troubleshooting

**`MongoDB connection error`**
→ Check `MONGODB_URI` in `.env` — make sure password is correct
→ Check Atlas Network Access allows `0.0.0.0/0`

**`Cannot reach backend`** (frontend shows red status)
→ Run `npm run dev` — make sure you see the startup banner
→ Check Backend URL in frontend settings is `http://localhost:3001`

**`n8n responded with 404`**
→ Make sure n8n is running on port 5678
→ Make sure your workflow is **activated** (green toggle in n8n)
→ Check `N8N_WEBHOOK_URL` in `.env` matches your webhook path

**CORS errors in browser console**
→ Add your frontend URL to `FRONTEND_URL` in `.env`
→ If opening HTML as a `file://` URL, it should work — `null` origin is allowed

**Login not working**
→ Register first (the demo user isn't created automatically)
→ Register with email `demo@tellex.ai` and password `demo123` for demo day
