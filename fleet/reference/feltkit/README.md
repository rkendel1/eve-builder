# FeltKit, for workers in this machine

You are writing a FeltKit application. FeltKit cannot be installed or run inside this machine: the application is
built and boot-verified by FeltKit on the trusted host when it is deployed (`feltkit deploy --target vercel`), and an
artifact that does not build is refused. So follow the real API exactly; do not guess it.

- `SKILL.md`: how a FeltKit application is written (the `feltkit()` app, `app.collection`, `app.query`,
  `app.mutation`, `s` schemas, the React client). `DATA.md`: reading and writing data.
- `example/`: a complete, minimal FeltKit application that builds and deploys. Start from its structure:
  - `package.json` depends on `@feltdb/feltkit` (and React, Vite for the frontend).
  - `feltkit/app.ts` defines the app with `feltkit({ name, roles })` and its collections.
  - `feltkit/<module>.ts` exports functions (`app.query`, `app.mutation`); `access: "public"` needs no sign-in.
  - `index.html` and `src/main.tsx` are the frontend (Vite + React).
- Keep the application small. Do not add files FeltKit generates (`feltkit/_generated/`, `node_modules/`).

## Checklist: what FeltKit's build requires

Write these five files, the same way the example does (change names and content, not the structure):

1. `package.json`: the example's, with your `name`. Keep its dependencies and versions exactly:
   `@feltdb/feltkit` 0.5.4, `react` and `react-dom` 19.3.1, and devDependencies `vite` 8.3.8 and
   `@vitejs/plugin-react` 6.3.0.
2. `feltkit/app.ts`: `export const app = feltkit({ name, roles })` and **at least one** `app.collection(...)`.
3. `feltkit/<module>.ts`: at least one function, e.g. an `app.query({ access: "public", handler })`.
4. `index.html` at the top level, with `<div id="root"></div>` and
   `<script type="module" src="/src/main.tsx"></script>`.
5. `src/main.tsx`: a React component rendered with `createRoot(document.getElementById("root")!)`, and
   `vite.config.ts`: the example's (`plugins: [react()]`).

Plain browser code (timers, `Date`, CSS) goes in `src/main.tsx`; it does not need the backend.
