import { app, notes } from "./app.js";

/** The latest notes, for anyone (access: "public" needs no sign-in). */
export const latest = app.query({
  access: "public",
  handler: async (ctx) => ctx.db.find(notes, {}, { orderBy: [{ field: "createdAt", direction: "desc" }], limit: 10 }),
});
