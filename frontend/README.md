# Forestry Law Frontend

React + Vite frontend for the Forestry Law portal.

## Run
```bash
npm install
npm run dev
```

The Vite dev server proxies `/api` to `http://localhost:3000`.

Do not place Gemini/Google secrets in `VITE_*` variables. Website chatbot calls authenticate with the user's JWT.
