import { sql } from "./index";

await sql`drop schema if exists public cascade`;
await sql`create schema public`;
await sql.end();
console.log("public schema reset");
