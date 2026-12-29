# Chessopedia

## Run
    npm install
    npm run dev
Without Supabase keys the app runs on the sample data.

## Supabase
1. Run `supabase/schema.sql`, then `supabase/seed.sql`, in the SQL editor.
2. Copy `.env.example` to `.env` and fill in the URL and anon key (never the service_role key).

Progress is saved locally in the browser (`localStorage`). Change the name with `VITE_APP_TITLE`.

## Review suggestions
In the Table Editor, filter `is_approved = false`, check the link, length and that it is free, then set it to true.

## Before launch
- Verify playlist video counts and channel metadata periodically.
- Configure your host to serve index.html for `/ladder` and `/submit`.
- Anonymous submissions have no rate limit or CAPTCHA.
