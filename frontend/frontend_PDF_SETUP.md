# PDF / News UI update

The news detail page now has real working actions:
- Tải bài viết PDF: opens the browser print dialog; choose **Save as PDF / Lưu dưới dạng PDF**. This preserves Vietnamese text and images reliably without requiring a server-side PDF service.
- In bài viết: print-only layout hides navigation and action controls.
- Chia sẻ: uses Web Share API when available, otherwise copies the article URL.

The home page has a three-column news layout: Tin mới nhất | Tin nổi bật | Đáng chú ý, populated from `/news`.

Run:
```bash
cd frontend
npm install
npm run dev
```
