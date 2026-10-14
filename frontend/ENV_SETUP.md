# Frontend `.env` setup

The frontend uses Vite. The supplied `frontend/.env` is configured to use `/api` as the API base URL.

## Local development

1. Start the backend separately so it listens on `http://localhost:3000`.
2. In a terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Vite proxies requests from `/api` to `http://localhost:3000` using `vite.config.js`.

## Docker / Nginx

When the frontend is served through the provided Nginx configuration, requests to `/api` are proxied to `http://backend:3000` on the Docker Compose network. Keeping `VITE_API_BASE_URL=/api` allows the same API path to work in both local development and the Compose deployment, provided the backend service is available.

The root-level Compose `.env` (if present) is different: it supplies values to Docker Compose substitutions such as database ports and container configuration. `backend/.env` is read by the backend container. `frontend/.env` supplies variables to Vite at build/dev time.

## Security

Any variable prefixed with `VITE_` can be included in the browser bundle and is visible to users. Do not put Gemini/Google API keys, JWT signing secrets, database credentials, Redis passwords, or developer/backdoor keys in this file. `VITE_CHATBOT_API_KEY` is intentionally blank. Only fill it if the backend team confirms that a client-visible API key is designed and safe for browser use.

The frontend `.env` is ignored by Git in this project. The `.env.example` file is the safe template to commit/share.
