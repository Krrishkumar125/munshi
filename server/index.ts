import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 8787);
const app = createApp({
  GROQ_API_KEY: process.env.GROQ_API_KEY,
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  GROQ_MODEL: process.env.GROQ_MODEL,
  GEMINI_MODEL: process.env.GEMINI_MODEL,
  ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS,
  STATIC_DIR: process.env.STATIC_DIR,
});
app.listen(port, () => {
  console.log("Munshi server on http://localhost:" + port + " (groq: " + (process.env.GROQ_API_KEY ? "on" : "off") + ", gemini: " + (process.env.GEMINI_API_KEY ? "on" : "off") + ", deterministic: on)");
});
