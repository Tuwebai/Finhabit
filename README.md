# FinHabit - Personal Finance & Habit Tracker

An enterprise-grade full-stack web application designed to help users manage their personal finances and track habits that impact their financial goals.

## Architecture & Tech Stack

- **Frontend**: React 19, Vite, Tailwind CSS v4, React Router, Zustand, Recharts, Lucide React.
- **Backend**: Node.js, Express.
- **Database**: SQLite (via `better-sqlite3`) for simplicity in this environment, but architected to be easily swappable with PostgreSQL via Prisma.
- **Authentication**: JWT-based authentication.
- **AI Integration**: Google Gemini API (`gemini-3.1-pro-preview`) for intelligent receipt analysis.

## Features

- **Dashboard**: Real-time KPIs, cash flow charts, and recent transactions.
- **Transactions**: Manual entry or AI-powered receipt scanning.
- **Habits**: Track atomic habits linked to financial goals with streak tracking.
- **Goals**: Visual progress tracking for savings goals.

## Setup & Running

1. Install dependencies: `npm install`
2. Start the development server: `npm run dev`
3. The server runs on port 3000.

## Default Credentials

- **Email**: admin@example.com
- **Password**: admin123

## API Endpoints

- `POST /api/auth/login` - Authenticate user
- `GET /api/auth/me` - Get current user
- `GET /api/dashboard` - Get dashboard KPIs and charts
- `GET /api/transactions` - List transactions
- `POST /api/transactions` - Create transaction
- `GET /api/accounts` - List accounts
- `GET /api/habits` - List habits with today's status
- `POST /api/habits/:id/toggle` - Toggle habit completion for today
- `POST /api/analyze-receipt` - Analyze receipt image using Gemini AI
