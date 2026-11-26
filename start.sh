#!/usr/bin/env bash
set -e
echo "🚀 Starting RealKYC – Real-Time Video KYC Engine"
echo ""

# Start backend
echo "▶ Starting FastAPI backend on http://localhost:8000 ..."
cd backend && python main.py &
BACKEND_PID=$!
cd ..
sleep 3

# Start frontend
echo "▶ Starting React frontend on http://localhost:5173 ..."
cd frontend && npm run dev &
FRONTEND_PID=$!
cd ..
sleep 4

echo ""
echo "✅ RealKYC is running!"
echo "   Frontend : http://localhost:5173"
echo "   API Docs : http://localhost:8000/api/docs"
echo ""
echo "Press Ctrl+C to stop."

# Open browser
if command -v xdg-open &>/dev/null; then xdg-open http://localhost:5173; fi
if command -v open &>/dev/null; then open http://localhost:5173; fi

wait $BACKEND_PID $FRONTEND_PID
