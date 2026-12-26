
# Krikbuzz Live 🏏

A real-time cricket match dashboard built with React, Node.js, Express, Socket.IO, and PostgreSQL.

## 🚀 Live Demo

https://krikbuzz-live-1jo8.onrender.com

## 📌 Project Overview

Krikbuzz Live is a web-based cricket dashboard that displays match information and real-time score updates. It connects a React frontend with an Express backend using Socket.IO and stores match data in PostgreSQL.

## ✨ Features

- Live cricket score updates using Socket.IO.
- Match overview and scorecard.
- Ball-by-ball match updates.
- Fan chat.
- Match predictions.
- Prediction leaderboard.
- Rule-based AI assistant.
- PostgreSQL database integration.
- Reconnection support for Socket.IO clients.

## 🛠️ Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite |
| Backend | Node.js, Express |
| Real-time communication | Socket.IO |
| Database | PostgreSQL |
| Authentication | JWT, bcryptjs |
| Hosting | Render |

## 📂 Project Structure

```text
krikbuzz-live/
├── public/
├── src/
│   ├── App.jsx
│   ├── App.css
│   └── ...
├── server/
│   ├── server.js
│   ├── db.js
│   └── ...
├── README.md
├── ARCHITECTURE.md
└── package.json
```

## ⚙️ Local Setup

### 1. Clone the repository

```bash
git clone https://github.com/divyarya09-svg/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Install frontend dependencies

```bash
npm install
```

### 3. Install backend dependencies

```bash
cd server
npm install
```

### 4. Configure environment variables

Create a `.env` file inside the `server` folder using `.env.example`.

Required variables:

- `DATABASE_URL`
- `JWT_SECRET`
- `PORT`
- `CLIENT_URL`

Never commit your actual `.env` file or credentials.

### 5. Start the backend

```bash
node server.js
```

### 6. Start the frontend

Open another terminal in the project root:

```bash
npm run dev
```

Open the local Vite URL shown in the terminal.

## 🔐 Test Logins

No public test credentials are provided in this README. Use the application's registration flow or evaluator-provided test credentials.

## 🧪 Testing

- Backend health endpoint checked successfully.
- PostgreSQL database connection verified.
- Socket.IO connection verified from the deployed frontend.
- Match state successfully received from the backend.
- Live deployment checked.

## 🤖 AI Usage Log

AI assistance was used during development for debugging, understanding errors, reviewing code, and improving project documentation.

The AI Assistant inside the application currently uses rule-based responses. It is not a generative AI model.

## 📊 Feature Status

| Feature | Status |
|---|---|
| Live score dashboard | Implemented |
| Socket.IO connection | Implemented |
| PostgreSQL integration | Implemented |
| Scorecard | Implemented |
| Fan chat | Implemented |
| Predictions | Implemented |
| Prediction leaderboard | Implemented |
| Rule-based AI assistant | Implemented |

## 👨‍💻 Developer

Built as a real-time cricket dashboard project.

## 📄 License

For educational and demonstration purposes.
```
