// server.js — Gemini Vision (classification + reuse + recycle)
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json({ limit: "12mb" }));

app.use(
  rateLimit({
    windowMs: 60 * 1000,
    max: 50
  })
);

if (!process.env.GEMINI_API_KEY) {
  console.error("❌ GEMINI_API_KEY missing");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const MODEL_ID = "gemini-2.5-flash";
const model = genAI.getGenerativeModel({ model: MODEL_ID });

/* ---------- Helper: robust JSON extraction ---------- */
function extractJson(text) {
  if (!text) return null;

  let cleaned = text.replace(/```(?:json)?/gi, "").replace(/```/g, "").trim();
  if (cleaned.toLowerCase().startsWith("json")) cleaned = cleaned.slice(4).trim();

  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) return null;

  let candidate = match[0];

  try {
    return JSON.parse(candidate);
  } catch {
    try {
      let fixed = candidate.replace(
        /([,{]\s*)([A-Za-z0-9_\-\$]+)\s*:/g,
        '$1"$2":'
      );
      fixed = fixed.replace(/'/g, '"');
      fixed = fixed.replace(/,\s*}/g, "}");
      fixed = fixed.replace(/,\s*]/g, "]");
      return JSON.parse(fixed);
    } catch {
      return null;
    }
  }
}

/* ---------- Health ---------- */
app.get("/health", (_, res) => {
  res.json({ ok: true });
});

/* ---------- Identify ---------- */
app.post("/identify", async (req, res) => {
  try {
    const { image } = req.body;
    if (!image || image.length < 200)
      return res.status(400).json({ error: "Invalid image" });

    const prompt = `
You are an AI that first IDENTIFIES the object in an image,
then gives sustainability guidance.

Return ONLY valid JSON in this exact format:

{
  "classification": {
    "primary": "<main object name>",
    "alternatives": [
      { "name": "<alt name>", "confidence": 0.95 }
    ]
  },
  "reuse": [
    "<practical reuse idea>",
    "<another reuse idea>"
  ],
  "recycle": {
    "category": "<waste category>",
    "how": "<how to recycle>",
    "notes": "<warnings or safety notes>"
  },
  "tips": [
    "<eco-friendly tip>",
    "<energy or safety tip>"
  ]
}

Rules:
- Base classification strictly on the image
- Reuse & recycle must match the object
- JSON only, no markdown, no explanation
`;

    const result = await model.generateContent([
      { inlineData: { data: image, mimeType: "image/jpeg" } },
      prompt
    ]);

    const text = result.response.text();
    const parsed = extractJson(text);

    if (!parsed) {
      return res.json({
        classification: { primary: "unknown", alternatives: [] },
        reuse: [],
        recycle: {},
        tips: [],
        raw: text.slice(0, 1000)
      });
    }

    res.json({ ...parsed, model: MODEL_ID });

  } catch (err) {
    console.error("Gemini error:", err);
    res.status(500).json({ error: "Identification failed" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () =>
  console.log(`🔥 Gemini server running on port ${PORT}`)
);
