import Anthropic from "@anthropic-ai/sdk";
import { config } from "../config.js";

export interface IssueForFix {
  ruleId: string;
  impact: string | null;
  help: string;
  description: string;
  html: string;
  failureSummary: string;
  pageUrl: string;
}

export interface AiFix {
  explanation: string;
  fixedCode: string;
}

const SYSTEM_PROMPT = `You are a senior frontend engineer and accessibility expert (WCAG 2.2).
You receive one accessibility violation found by axe-core on a live website.
Reply with ONLY a JSON object, no markdown fences, in this exact shape:
{"explanation": "...", "fixedCode": "..."}
- "explanation": 2-4 short sentences in simple English: what is wrong, who it affects, and how the fix solves it.
- "fixedCode": the corrected HTML (or JSX if the snippet looks like React) for the SAME element. Keep the original classes and content; change only what is needed.`;

/**
 * Free-first provider setup. All of these except "claude" have a free option:
 *  - groq   : free tier, no credit card (https://console.groq.com)
 *  - gemini : free tier via Google AI Studio (https://aistudio.google.com)
 *  - ollama : runs on your own laptop, completely free, no key
 *  - claude : paid, best quality
 * groq, gemini and ollama all speak the OpenAI-compatible chat API, so one function handles them.
 */
const OPENAI_COMPATIBLE: Record<string, { baseUrl: string; defaultModel: string; needsKey: boolean }> = {
  groq: { baseUrl: "https://api.groq.com/openai/v1", defaultModel: "openai/gpt-oss-120b", needsKey: true },
  gemini: {
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-flash",
    needsKey: true,
  },
  ollama: { baseUrl: "http://localhost:11434/v1", defaultModel: "llama3.2", needsKey: false },
};

/** Pull the first {...} block out of the model's reply and validate it. */
export function parseFix(text: string): AiFix {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("AI reply did not contain JSON");
  const data = JSON.parse(text.slice(start, end + 1)) as Partial<AiFix>;
  if (typeof data.explanation !== "string" || typeof data.fixedCode !== "string") {
    throw new Error("AI reply was missing explanation or fixedCode");
  }
  return { explanation: data.explanation.trim(), fixedCode: data.fixedCode.trim() };
}

function buildPrompt(issue: IssueForFix): string {
  return `Page: ${issue.pageUrl}
Rule: ${issue.ruleId} (impact: ${issue.impact ?? "unknown"})
Problem: ${issue.help}
Details: ${issue.description}
axe-core says: ${issue.failureSummary}

Failing element:
${issue.html}`;
}

async function callOpenAiCompatible(provider: string, prompt: string): Promise<string> {
  const p = OPENAI_COMPATIBLE[provider];
  if (p.needsKey && !config.aiApiKey) {
    throw new Error(`AI_API_KEY is not set in apps/api/.env (needed for ${provider}). See SETUP.md, Step 6.`);
  }
  const res = await fetch(`${process.env.AI_BASE_URL || p.baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(config.aiApiKey ? { Authorization: `Bearer ${config.aiApiKey}` } : {}),
    },
    body: JSON.stringify({
      model: config.aiModel || p.defaultModel,
      temperature: 0.2,
      max_tokens: 1200,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (res.status === 429) throw new Error("Free AI limit reached for now. Please try again in a minute.");
  if (!res.ok) throw new Error(`${provider} API error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}

async function callClaude(prompt: string): Promise<string> {
  if (!config.aiApiKey) throw new Error("AI_API_KEY is not set in apps/api/.env (needed for claude).");
  const client = new Anthropic({ apiKey: config.aiApiKey });
  const message = await client.messages.create({
    model: config.aiModel || "claude-sonnet-5-5",
    max_tokens: 1200,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: prompt }],
  });
  let text = "";
  for (const block of message.content) {
    if (block.type === "text") text += block.text;
  }
  return text;
}

export async function generateFix(issue: IssueForFix): Promise<AiFix> {
  const provider = config.aiProvider;
  const prompt = buildPrompt(issue);
  let text: string;
  if (provider === "claude") text = await callClaude(prompt);
  else if (provider in OPENAI_COMPATIBLE) text = await callOpenAiCompatible(provider, prompt);
  else throw new Error(`Unknown AI_PROVIDER "${provider}". Use groq, gemini, ollama or claude.`);
  return parseFix(text);
}
