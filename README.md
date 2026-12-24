# Velon Constructions - Cost Estimator

A premium internal web application for construction cost estimation, material quantity calculation, and BOQ generation.

## Features

- **Dashboard**: Track and manage all project estimations.
- **Auto-Quantity Calculation**: Estimate materials based on built-up area and construction thumb rules.
- **Auto / Manual prices**: Auto reads Tamil Nadu market prices by city (`src/lib/live-rates.ts`, `/api/rates`); Manual lets you type your own. Saved estimates keep the prices they were quoted with.
- **New building or added floors**: Build on an empty plot, or add floors on top of an existing building.
- **Labour and other costs**: Labour, wastage, transport and miscellaneous are part of the expenses.
- **BOQ Generation**: A client PDF without costs or profit, and an internal PDF and Excel with them.
- **Version Control**: Duplicate and refine estimates (v1, v2, etc.).
- **Local Storage**: All data is persisted locally in the browser for speed and ease of use.

## Notes

- Floor and foundation adjustments are planning assumptions in `src/lib/estimate.ts`. Have a structural engineer review them.
- The main admin password is read from the `ADMIN_PASSWORD` environment variable (`/api/login`). Redeploy after changing it. Without it, the app uses a starter password saved per browser.
- Staff accounts and estimates are stored in the browser only. Sign-in keeps casual users out but is not server security. Use **Account Settings > Backup** often.

## Tech Stack

- **Framework**: Next.js 16 (App Router)
- **Styling**: Tailwind CSS 4 + Shadcn/UI
- **State Management**: Zustand with Persistence
- **Export**: jsPDF (PDF) & SheetJS (Excel)
- **Icons**: Lucide React

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```

2. Run the development server:
   ```bash
   npm run dev
   ```

3. Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Deployment on Vercel

This project is ready for one-click deployment on Vercel:

1. Push this code to a GitHub repository.
2. Connect the repository to Vercel.
3. Vercel will automatically detect Next.js and deploy the app.

## Project Structure

- `src/app`: Application routes and pages.
- `src/components`: Reusable UI components.
- `src/store`: Zustand state management and calculation logic.
- `src/lib`: Utility functions and constants.

---

Built with ❤️ for **Velon Constructions**
