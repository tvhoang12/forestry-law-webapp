# FE V10 — News discovery and truthful API states

## Changes
- Reworked the public News page with combined search (title, content, keywords/tags), category filtering, date range, page-size selection, pagination, and clear filters.
- Public news is sorted newest-first using published/created date fields.
- Public listing filters out records with draft/review/needs-changes statuses when a status is provided.
- Removed synthetic demo news from the public list and detail related-news fallback. Empty API results now show a genuine empty state; API failures show an error and retry action instead of blending mock content with real data.
- Added responsive styling for the filter controls, empty/error states, pagination, and image placeholders.
- Added icon paths for the news page's clear-filter and tree-placeholder controls.

## API assumptions / backend integration
- News API remains `/api/news` and `/api/news/:id` through the existing API service.
- Category values are read from `category.name`, `categoryName`, `category`, or `topic` where available.
- Date fields are read from `publishedAt`, `createdAt`, `created_at`, or `date`.
- Public visibility respects `status` / `publicationStatus`, `published`, and `isPublished` when present. The backend must enforce approval and publication permissions; client-side filtering is only presentation, not a security boundary.
- Category management UI and durable category storage require corresponding backend endpoints. The public page can read categories from returned news and from the local `lamluat_news_categories` preference if the Admin FE writes it.

## Build
Run `npm ci` and then `npm run build` inside `frontend/`. The current environment did not provide a working Vite installation, so a production build could not be verified here.
