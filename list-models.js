import { GoogleGenerativeAI } from "@google/generative-ai";
import dotenv from "dotenv";
dotenv.config();

const client = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

async function listModels() {
  try {
    const resp = await client.listModels();
    console.log("Available models:\n");
    for (const m of resp.models || []) {
      console.log(`- ${m.name} | supports: ${m.supportedGenerationMethods?.join(", ")}`);
    }
  } catch (err) {
    console.error("ListModels error:", err);
  }
}

listModels();
