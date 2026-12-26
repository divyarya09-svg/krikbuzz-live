
# Krikbuzz Live - Architecture

## 1. System Overview

Krikbuzz Live uses a client-server architecture.

- React + Vite provides the frontend.
- Node.js + Express provides backend APIs.
- Socket.IO handles real-time communication.
- PostgreSQL stores match and ball history.
- Render hosts the frontend and backend.

## 2. Architecture Diagram

```mermaid
flowchart TD
    A[Fan / User] --> B[React Frontend]
    B --> C[Express Backend]
    B <-->|Real-time updates| D[Socket.IO]
    D --> C
    C --> E[PostgreSQL Database]
    C --> F[REST API]
```

## 3. Data Flow

1. User opens the React application.
2. Frontend connects to the backend.
3. Socket.IO establishes a real-time connection.
4. Backend retrieves match information from PostgreSQL.
5. Match state is sent to connected clients.
6. New ball updates are stored and broadcast to connected fans.

## 4. Data Model

### Matches

| Field | Description |
|---|---|
| match_id | Unique match identifier |
| team_name | Team name |
| runs | Current runs |
| wickets | Current wickets |
| overs | Completed overs |
| balls | Balls in current over |
| target | Target score |

### Balls

| Field | Description |
|---|---|
| id | Unique ball record |
| match_id | Related match |
| sequence | Ball sequence number |
| runs | Runs scored |
| wicket | Wicket indicator |
| created_at | Record timestamp |

## 5. Technology Choices

- React: Component-based user interface.
- Express: Lightweight backend API framework.
- Socket.IO: Real-time, bidirectional communication.
- PostgreSQL: Relational storage for match information.
- Render: Cloud hosting for frontend and backend.

## 6. Design Trade-offs

- Socket.IO provides real-time updates without repeatedly polling the server.
- PostgreSQL provides structured and persistent match data.
- A single backend service keeps the initial deployment simpler.
- The AI Assistant currently uses rule-based responses rather than a generative AI model.
- The current leaderboard tracks prediction counts, not prediction accuracy.

## 7. Deployment

Frontend:
https://krikbuzz-live-1jo8.onrender.com

Backend:
https://krikbuzz-live-api-jmva.onrender.com

Both services are deployed on Render.
