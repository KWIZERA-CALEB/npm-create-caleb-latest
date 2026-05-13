# create-caleb

Generate a prompt-driven full-stack app with Groq, Gemini, OpenRouter, Express, MySQL, React, and Tailwind CSS v4.

## Usage

```bash
npm create caleb@latest my-app
```

You can also run:

```bash
npx create-caleb my-app
```

## What it generates

- Express backend with MySQL
- `express-session` authentication using username and password only
- React + Vite frontend
- Tailwind CSS v4 using `@tailwindcss/vite`
- Pages, routes, tables, and reports based on the prompt
- A distinct visual theme chosen for the project
- Backend `db-setup` script for creating the database and tables
- Frontend reference templates for varied UI directions
- `README.md` and `ERD.md`

## Goals of this package

- Match the user's prompt closely
- Avoid extra modules the prompt did not ask for
- Keep the generated code simple and readable
- Use Groq, not Ollama
- Create protected and public routes that behave correctly

## Notes

- Set `GROQ_API_KEY`, `GEMINI_API_KEY`, or `OPENROUTER_API_KEY` before running, or paste one when prompted.
- The generator targets Node.js 18+.
- Generated apps use MySQL and assume a local database unless the prompt says otherwise.

## Flags

```bash
npm create caleb@latest my-app -- --skip-install
```

- `--skip-install`: generate files without running `npm install`
- `--help`: show usage
