import { feltkit, s } from "@feltdb/feltkit";

/** The application: its name (its FeltDB namespace), its roles, and its collections. */
export const app = feltkit({ name: "hello-notes", roles: { visitor: ["notes.read"] } });

export const notes = app.collection("notes", { text: s.string({ maxLength: 500 }), createdAt: s.number() });
