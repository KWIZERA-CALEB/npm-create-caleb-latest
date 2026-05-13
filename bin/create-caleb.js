#!/usr/bin/env node

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";
import readline from "readline";
import Groq from "groq-sdk";
import prettier from "prettier";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FALLBACK_GROQ_KEYS = [""];

const R = "\x1b[0m";
const B = "\x1b[1m";
const D = "\x1b[2m";
const CY = "\x1b[36m";
const GR = "\x1b[32m";
const YE = "\x1b[33m";
const MG = "\x1b[35m";
const RE = "\x1b[31m";
const WH = "\x1b[37m";
const BK = "\x1b[40m";

const p = (s = "") => process.stdout.write(`${s}\n`);
const t = (color, s) => `${color}${s}${R}`;

let spinTimer = null;
function startSpin(label) {
  const frames = ["|", "/", "-", "\\"];
  let index = 0;
  process.stdout.write("\n");
  spinTimer = setInterval(() => {
    process.stdout.write(
      `\r  ${t(CY, frames[index++ % frames.length])}  ${t(D, label)}   `,
    );
  }, 90);
}

function stopSpin(label = "Done") {
  if (spinTimer) {
    clearInterval(spinTimer);
    spinTimer = null;
  }
  process.stdout.write(
    `\r  ${t(GR, "OK")}  ${t(B, label)}                              \n`,
  );
}

function failSpin(label = "Failed") {
  if (spinTimer) {
    clearInterval(spinTimer);
    spinTimer = null;
  }
  process.stdout.write(
    `\r  ${t(RE, "X")}  ${t(B, label)}                              \n`,
  );
}

function banner() {
  p("");
  p(t(BK + B, "  ╔═════════════════════════════════════════════════╗  "));
  p(
    t(
      BK + B,
      `  ║  ${t(CY, "◈ create-caleb")}  ${t(D, "·")}  ${t(MG, "yikorere nawe")}  ${t(BK + B, "║  ")}`,
    ),
  );
  p(
    t(
      BK + B,
      `  ║  ${t(D, "Express · MySQL · React · Tailwind v4")}     ${t(BK + B, "║  ")}`,
    ),
  );
  p(t(BK + B, "  ╚═════════════════════════════════════════════════╝  "));
  p("");
}

function rl() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

async function ask(question, fallback = "") {
  const iface = rl();
  return new Promise((resolve) => {
    iface.question(`  ${t(MG + B, "?")} ${t(B, question)} `, (answer) => {
      iface.close();
      resolve(answer.trim() || fallback);
    });
  });
}

async function choose(question, options) {
  p("");
  p(`  ${t(MG + B, "?")} ${t(B, question)}`);
  options.forEach((option, index) => {
    p(
      `    ${t(CY, `[${index + 1}]`)} ${option.label}  ${t(D, option.hint || "")}`,
    );
  });
  const iface = rl();
  return new Promise((resolve) => {
    iface.question(`  ${t(D, "Enter number:")} `, (answer) => {
      iface.close();
      const index = Number.parseInt(answer.trim(), 10) - 1;
      resolve(options[index] || options[0]);
    });
  });
}

async function confirm(question, defaultValue = true) {
  const hint = defaultValue ? "[Y/n]" : "[y/N]";
  const iface = rl();
  return new Promise((resolve) => {
    iface.question(
      `  ${t(MG + B, "?")} ${t(B, question)} ${t(D, hint)} `,
      (answer) => {
        iface.close();
        const value = answer.trim().toLowerCase();
        if (!value) {
          resolve(defaultValue);
          return;
        }
        resolve(value === "y" || value === "yes");
      },
    );
  });
}

async function formatGeneratedContent(filePath, content) {
  if (typeof content !== "string") {
    return JSON.stringify(content, null, 2);
  }
  const normalized = stripTypeScriptFromJavaScript(
    filePath,
    content.replace(/\r\n/g, "\n"),
  );
  const extension = path.extname(filePath).toLowerCase();
  const parserByExtension = {
    ".js": "babel",
    ".jsx": "babel",
    ".json": "json-stringify",
    ".css": "css",
    ".html": "html",
    ".md": "markdown",
  };
  const parser = parserByExtension[extension];
  if (!parser || filePath.endsWith("ERD.md")) {
    return normalized;
  }
  try {
    return await prettier.format(normalized, {
      parser,
      printWidth: 100,
      semi: true,
      singleQuote: false,
    });
  } catch {
    return normalized;
  }
}

function stripTypeScriptFromJavaScript(filePath, content) {
  const extension = path.extname(filePath).toLowerCase();
  if (![".js", ".jsx"].includes(extension)) {
    return content;
  }
  return content
    .replace(/^\s*import\s+type\s+[^;]+;\s*$/gm, "")
    .replace(/^\s*type\s+[A-Za-z0-9_$]+\s*=\s*[\s\S]*?;\s*$/gm, "")
    .replace(/^\s*interface\s+[A-Za-z0-9_$]+\s*\{[\s\S]*?\}\s*$/gm, "")
    .replace(
      /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+=/g,
      "$1 $2 =",
    )
    .replace(
      /(\(|,)\s*([A-Za-z_$][\w$]*)\s*:\s*([A-Za-z_$][A-Za-z0-9_$<>\[\]\s|,&?]+)(?=\s*[,)=])/g,
      "$1 $2",
    )
    .replace(/\)\s*:\s*([A-Za-z_$][A-Za-z0-9_$<>\[\]\s|,&?]+)(?=\s*\{)/g, ")")
    .replace(/as\s+[A-Za-z_$][A-Za-z0-9_$<>\[\]\s|,&?]+/g, "");
}

async function write(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const formatted = await formatGeneratedContent(filePath, content);
  fs.writeFileSync(filePath, formatted, "utf8");
}

function extractJSONObject(raw) {
  if (!raw || typeof raw !== "string") {
    throw new Error("Empty AI response");
  }
  let text = raw.trim();
  text = text
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const start = text.search(/[{\[]/);
  if (start === -1) {
    throw new Error("No JSON found in AI response");
  }
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < text.length; i += 1) {
    const char = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === '"') {
        inString = false;
      }
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{" || char === "[") {
      depth += 1;
    } else if (char === "}" || char === "]") {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  if (end === -1) {
    throw new Error("Incomplete JSON in AI response");
  }
  return JSON.parse(text.slice(start, end + 1));
}

function sanitizeProjectName(value) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/--+/g, "-");
}

function normalizeFileList(parsed) {
  if (!parsed || !Array.isArray(parsed.files)) {
    throw new Error("AI response did not include a files array");
  }
  return parsed.files
    .filter(
      (file) =>
        file &&
        typeof file.path === "string" &&
        typeof file.content === "string",
    )
    .map((file) => ({
      path: file.path.replace(/\\/g, "/").replace(/^\/+/, ""),
      content: file.content,
    }));
}

function hasMeaningfulContent(content) {
  if (typeof content !== "string") {
    return false;
  }
  const normalized = content
    .replace(/\r\n/g, "\n")
    .replace(/\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  if (!normalized || normalized.length < 24) {
    return false;
  }
  return ![
    "app generated successfully.",
    "generated successfully.",
    "placeholder",
    "todo",
    "lorem ipsum",
  ].includes(normalized);
}

function uniqueBy(items, keyFn) {
  const seen = new Set();
  return items.filter((item) => {
    const key = keyFn(item);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

function toComponentName(name) {
  return String(name || "")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");
}

function getPageComponentName(page) {
  const componentName = toComponentName(page?.name);
  if (
    !componentName ||
    !/^[A-Z][A-Za-z0-9]*$/.test(componentName) ||
    page?.path === "*"
  ) {
    return "NotFound";
  }
  return componentName;
}

function normalizePagePath(input, fallbackName) {
  if (input === "*") {
    return "*";
  }
  if (input && input.startsWith("/")) {
    return input;
  }
  const slug = String(input || fallbackName || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug ? `/${slug}` : "/";
}

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function buildFontTheme() {
  const fontPairs = [
    { heading: "Poppins", body: "Inter" },
    { heading: "Roboto Slab", body: "Roboto" },
    { heading: "Manrope", body: "Manrope" },
    { heading: "Space Grotesk", body: "DM Sans" },
    { heading: "Syne", body: "Outfit" },
  ];
  return pickRandom(fontPairs);
}

function ensureArchitectureDefaults(architecture) {
  const pages = Array.isArray(architecture.pages) ? architecture.pages : [];
  const basePages = [
    {
      name: "Home",
      path: "/",
      auth: false,
      description: "Landing page for the application",
    },
    {
      name: "Dashboard",
      path: "/dashboard",
      auth: true,
      description: "Main dashboard with summary cards and quick actions",
    },
    {
      name: "Login",
      path: "/login",
      auth: false,
      description: "User login page",
    },
    {
      name: "Register",
      path: "/register",
      auth: false,
      description: "User registration page",
    },
    {
      name: "Logout",
      path: "/logout",
      auth: true,
      description: "User logout action page",
    },
    { name: "Not Found", path: "*", auth: false, description: "404 page" },
  ];

  architecture.pages = uniqueBy(
    [...pages, ...basePages].map((page) => ({
      ...page,
      name: page.name || "Page",
      path: normalizePagePath(page.path, page.name),
      auth: Boolean(page.auth),
      description: page.description || `${page.name} page`,
    })),
    (page) => page.path.toLowerCase(),
  );

  const routes = Array.isArray(architecture.routes) ? architecture.routes : [];
  const authRoutes = [
    {
      method: "POST",
      path: "/api/auth/register",
      auth: false,
      description: "Register a user",
      requestFields: ["username", "password"],
    },
    {
      method: "POST",
      path: "/api/auth/login",
      auth: false,
      description: "Log in a user",
      requestFields: ["username", "password"],
    },
    {
      method: "POST",
      path: "/api/auth/logout",
      auth: true,
      description: "Log out the current user",
      requestFields: [],
    },
    {
      method: "GET",
      path: "/api/auth/me",
      auth: true,
      description: "Get current user",
      requestFields: [],
    },
  ];

  architecture.routes = uniqueBy(
    [...routes, ...authRoutes].map((route) => ({
      ...route,
      method: (route.method || "GET").toUpperCase(),
      auth: Boolean(route.auth),
      requestFields: Array.isArray(route.requestFields)
        ? route.requestFields
        : [],
    })),
    (route) => `${route.method}:${route.path}`,
  );

  if (!architecture.theme) {
    architecture.theme = {};
  }
  if (!architecture.theme.fonts) {
    architecture.theme.fonts = buildFontTheme();
  }

  return architecture;
}

function getFile(files, filePath) {
  return files.find((file) => file.path.replace(/^\.?\//, "") === filePath);
}

function upsertFile(files, filePath, content) {
  const existing = getFile(files, filePath);
  if (existing) {
    existing.content = content;
  } else {
    files.push({ path: filePath, content });
  }
}

function ensureJsonFile(files, filePath, updater) {
  const existing = getFile(files, filePath);
  let parsed = {};
  if (existing?.content) {
    try {
      parsed = JSON.parse(existing.content);
    } catch {
      parsed = {};
    }
  }
  const next = updater(parsed);
  upsertFile(files, filePath, JSON.stringify(next, null, 2));
}

function buildSchemaSQL(tables) {
  const tableMap = new Map(tables.map((table) => [table.name, table]));
  return tables
    .map((table) => {
      const lines = table.columns.map((column) => {
        let line = `  \`${column.name}\` ${column.type}`;
        if (column.primaryKey) line += " PRIMARY KEY";
        if (column.autoIncrement) line += " AUTO_INCREMENT";
        if (column.notNull && !column.primaryKey) line += " NOT NULL";
        if (column.unique) line += " UNIQUE";
        if (column.default !== null && column.default !== undefined) {
          if (typeof column.default === "number") {
            line += ` DEFAULT ${column.default}`;
          } else if (
            String(column.default).toUpperCase() === "CURRENT_TIMESTAMP"
          ) {
            line += " DEFAULT CURRENT_TIMESTAMP";
          } else {
            line += ` DEFAULT '${String(column.default).replace(/'/g, "''")}'`;
          }
        }
        return line;
      });
      const foreignKeys = table.columns
        .filter(
          (column) =>
            column.references?.table &&
            column.references?.column &&
            tableMap.has(column.references.table),
        )
        .map(
          (column) =>
            `  FOREIGN KEY (\`${column.name}\`) REFERENCES \`${column.references.table}\`(\`${column.references.column}\`)`,
        );
      return `CREATE TABLE IF NOT EXISTS \`${table.name}\` (\n${[...lines, ...foreignKeys].join(",\n")}\n);\n`;
    })
    .join("\n");
}

async function repairJSON(groq, raw, shape, label) {
  const system = `Convert the input into valid JSON. Return only JSON. Keep every code string intact. Shape: ${shape}`;
  const user = `Repair this into valid JSON only:\n\n${raw}`;
  const response = await groq.chat.completions.create({
    model: "llama-3.3-70b-versatile",
    temperature: 0,
    max_tokens: 8192,
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  return extractJSONObject(response.choices[0]?.message?.content?.trim() || "");
}

function isRetriableGroqError(error) {
  const message = String(error?.message || "");
  return (
    message.includes("rate_limit_exceeded") ||
    message.includes('"code":"rate_limit_exceeded"') ||
    message.includes("401") ||
    message.includes("429") ||
    message.toLowerCase().includes("invalid api key")
  );
}

function extractGroqRetryDelay(error) {
  const message = String(error?.message || "");
  const match = message.match(
    /Please try again in ([^.,]+(?:\.[0-9]+)?[a-z]+)/i,
  );
  return match ? match[1] : "";
}

function resolveGroqKeys() {
  const envKeys = [
    ...(process.env.GROQ_API_KEYS || "").split(","),
    process.env.GROQ_API_KEY || "",
    ...FALLBACK_GROQ_KEYS,
  ];
  return [...new Set(envKeys.map((key) => key.trim()).filter(Boolean))];
}

function resolveEnvKeys(...values) {
  return [
    ...new Set(
      values
        .flatMap((value) => (value || "").split(","))
        .map((key) => key.trim())
        .filter(Boolean),
    ),
  ];
}

function resolveGeminiKeys() {
  return resolveEnvKeys(
    process.env.GEMINI_API_KEYS || "",
    process.env.GOOGLE_API_KEYS || "",
    process.env.GEMINI_API_KEY || "",
    process.env.GOOGLE_API_KEY || "",
  );
}

function resolveOpenRouterKeys() {
  return resolveEnvKeys(
    process.env.OPENROUTER_API_KEYS || "",
    process.env.OPENROUTER_API_KEY || "",
  );
}

function createAiProviders() {
  const providers = [];
  const groqKeys = resolveGroqKeys();
  if (groqKeys.length > 0) {
    providers.push({
      name: "Groq",
      type: "groq",
      manager: createGroqManager(groqKeys),
    });
  }
  const geminiKeys = resolveGeminiKeys();
  if (geminiKeys.length > 0) {
    providers.push({
      name: "Gemini",
      type: "gemini",
      keys: geminiKeys,
      model: process.env.GEMINI_MODEL || "gemini-2.5-flash",
    });
  }
  const openRouterKeys = resolveOpenRouterKeys();
  if (openRouterKeys.length > 0) {
    providers.push({
      name: "OpenRouter",
      type: "openrouter",
      keys: openRouterKeys,
      model:
        process.env.OPENROUTER_MODEL ||
        "meta-llama/llama-3.3-70b-instruct:free",
    });
  }
  return providers;
}

function createGroqManager(keys) {
  return {
    clients: keys.map((apiKey) => ({ apiKey, client: new Groq({ apiKey }) })),
    currentIndex: 0,
  };
}

async function askForReplacementGroqKey(manager) {
  p("");
  p(t(YE, "  All configured Groq keys are unavailable right now."));
  const key = await ask("Paste another Groq API key:");
  if (!key) {
    throw new Error("No working Groq API key was provided");
  }
  const trimmed = key.trim();
  if (!manager.clients.some((entry) => entry.apiKey === trimmed)) {
    manager.clients.push({
      apiKey: trimmed,
      client: new Groq({ apiKey: trimmed }),
    });
  }
}

async function callGroq(
  manager,
  { system, user, spinLabel, jsonShape, maxTokens = 8192 },
) {
  startSpin(spinLabel);
  while (true) {
    let lastError = null;
    for (let offset = 0; offset < manager.clients.length; offset += 1) {
      const index = (manager.currentIndex + offset) % manager.clients.length;
      const { client } = manager.clients[index];
      try {
        const response = await client.chat.completions.create({
          model: "llama-3.3-70b-versatile",
          temperature: 0.2,
          max_tokens: maxTokens,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        });
        const raw = response.choices[0]?.message?.content?.trim() || "";
        manager.currentIndex = index;
        if (!jsonShape) {
          stopSpin(spinLabel);
          return raw;
        }
        try {
          const parsed = extractJSONObject(raw);
          stopSpin(spinLabel);
          return parsed;
        } catch (error) {
          lastError = error;
          const repaired = await repairJSON(client, raw, jsonShape, spinLabel);
          stopSpin(spinLabel);
          return repaired;
        }
      } catch (error) {
        lastError = error;
        if (!isRetriableGroqError(error)) {
          failSpin(`${spinLabel} failed`);
          throw error;
        }
      }
    }
    const retryDelay = extractGroqRetryDelay(lastError);
    failSpin(`${spinLabel} failed`);
    if (retryDelay) {
      p(
        `  ${t(YE, `Configured keys are rate-limited. Earliest retry: ${retryDelay}`)}`,
      );
    }
    throw lastError || new Error(`${spinLabel} failed`);
  }
}

async function requestGeminiText(apiKey, model, system, user, maxTokens) {
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: maxTokens,
        },
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`Gemini request failed with ${response.status}`);
  }
  const data = await response.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .map((part) => part?.text || "")
    .join("")
    .trim();
  if (!text) {
    throw new Error("Gemini returned an empty response");
  }
  return text;
}

async function requestOpenRouterText(apiKey, model, system, user, maxTokens) {
  const messages = [];
  if (system) {
    messages.push({ role: "system", content: system });
  }
  messages.push({ role: "user", content: user });
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer":
          process.env.OPENROUTER_REFERER || "https://aistudio.google.com",
        "X-OpenRouter-Title": process.env.OPENROUTER_TITLE || "create-caleb",
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.2,
        max_tokens: maxTokens,
      }),
    },
  );
  if (!response.ok) {
    throw new Error(`OpenRouter request failed with ${response.status}`);
  }
  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content?.trim() || "";
  if (!text) {
    throw new Error("OpenRouter returned an empty response");
  }
  return text;
}

async function runPromptWithTextProvider(
  providerName,
  runner,
  { system, user, spinLabel, jsonShape, maxTokens = 8192 },
) {
  startSpin(spinLabel);
  try {
    const raw = await runner(system, user, maxTokens);
    if (!jsonShape) {
      stopSpin(spinLabel);
      return raw;
    }
    try {
      const parsed = extractJSONObject(raw);
      stopSpin(spinLabel);
      return parsed;
    } catch (error) {
      const repaired = await runner(
        `Convert the input into valid JSON. Return only JSON. Keep every code string intact. Shape: ${jsonShape}`,
        `Repair this into valid JSON only:\n\n${raw}`,
        8192,
      );
      const parsed = extractJSONObject(repaired);
      stopSpin(spinLabel);
      return parsed;
    }
  } catch (error) {
    failSpin(`${spinLabel} failed`);
    throw new Error(`${providerName} failed: ${error.message || error}`);
  }
}

async function callGemini(
  apiKey,
  {
    system,
    user,
    spinLabel,
    jsonShape,
    maxTokens = 8192,
    model = "gemini-2.5-flash",
  },
) {
  return runPromptWithTextProvider(
    "Gemini",
    (promptSystem, promptUser, promptMaxTokens) =>
      requestGeminiText(
        apiKey,
        model,
        promptSystem,
        promptUser,
        promptMaxTokens,
      ),
    { system, user, spinLabel, jsonShape, maxTokens },
  );
}

async function callOpenRouter(
  apiKey,
  {
    system,
    user,
    spinLabel,
    jsonShape,
    maxTokens = 8192,
    model = process.env.OPENROUTER_MODEL ||
      "meta-llama/llama-3.3-70b-instruct:free",
  },
) {
  return runPromptWithTextProvider(
    "OpenRouter",
    (promptSystem, promptUser, promptMaxTokens) =>
      requestOpenRouterText(
        apiKey,
        model,
        promptSystem,
        promptUser,
        promptMaxTokens,
      ),
    { system, user, spinLabel, jsonShape, maxTokens },
  );
}

async function callWithFallback(options) {
  const groqKeys = resolveGroqKeys();
  const geminiKeys = resolveGeminiKeys();
  const openRouterKeys = resolveOpenRouterKeys();
  const attempts = [];
  if (groqKeys.length > 0) {
    attempts.push({ type: "groq", manager: createGroqManager(groqKeys) });
  }
  if (geminiKeys.length > 0) {
    attempts.push({ type: "gemini", apiKey: geminiKeys[0] });
  }
  if (openRouterKeys.length > 0) {
    attempts.push({ type: "openrouter", apiKey: openRouterKeys[0] });
  }
  if (attempts.length === 0) {
    throw new Error("No AI provider keys were configured");
  }

  let lastError = null;
  for (const attempt of attempts) {
    try {
      if (attempt.type === "groq") {
        return await callGroq(attempt.manager, options);
      }
      if (attempt.type === "gemini") {
        return await callGemini(attempt.apiKey, options);
      }
      return await callOpenRouter(attempt.apiKey, options);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error("All AI providers failed");
}

function ensureFrontendPackage(frontendFiles) {
  ensureJsonFile(frontendFiles, "package.json", (pkg) => ({
    name: pkg.name || "frontend",
    private: true,
    version: pkg.version || "0.0.0",
    type: "module",
    scripts: {
      ...(pkg.scripts || {}),
      dev: "vite",
      build: "vite build",
      lint: "eslint .",
      preview: "vite preview",
    },
    dependencies: {
      ...(pkg.dependencies || {}),
      "@tailwindcss/vite": "^4.3.0",
      axios: "^1.16.0",
      react: "^19.2.0",
      "react-dom": "^19.2.0",
      "react-router-dom": "^7.15.0",
      tailwindcss: "^4.3.0",
    },
    devDependencies: {
      ...(pkg.devDependencies || {}),
      "@eslint/js": "^9.39.1",
      "@types/react": "^19.2.5",
      "@types/react-dom": "^19.2.3",
      "@vitejs/plugin-react": "^5.1.1",
      eslint: "^9.39.1",
      "eslint-plugin-react-hooks": "^7.0.1",
      "eslint-plugin-react-refresh": "^0.4.24",
      globals: "^16.5.0",
      vite: "^7.2.4",
    },
  }));

  upsertFile(
    frontendFiles,
    "eslint.config.js",
    `import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import reactRefresh from "eslint-plugin-react-refresh";

export default [
  {
    ignores: ["dist"],
  },
  {
    files: ["**/*.{js,jsx}"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.browser,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      "react-hooks": reactHooks,
      "react-refresh": reactRefresh,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      "react-refresh/only-export-components": ["warn", { allowConstantExport: true }],
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
];
`,
  );

  upsertFile(
    frontendFiles,
    "vite.config.js",
    `import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
});
`,
  );

  const globalsCss = getFile(frontendFiles, "src/styles/globals.css");
  if (!globalsCss || !globalsCss.content.includes('@import "tailwindcss";')) {
    upsertFile(
      frontendFiles,
      "src/styles/globals.css",
      `@import "tailwindcss";
`,
    );
  }
}

function ensureBackendPackage(backendFiles) {
  ensureJsonFile(backendFiles, "package.json", (pkg) => ({
    name: pkg.name || "backend",
    private: true,
    version: pkg.version || "1.0.0",
    type: "module",
    scripts: {
      ...(pkg.scripts || {}),
      dev: "node --watch src/index.js",
      start: "node src/index.js",
      "db-setup": "node src/scripts/db-setup.js",
      lint: "eslint .",
    },
    dependencies: {
      ...(pkg.dependencies || {}),
      bcryptjs: "^3.0.2",
      cors: "^2.8.5",
      dotenv: "^17.2.3",
      express: "^5.1.0",
      "express-session": "^1.18.2",
      mysql2: "^3.15.3",
      zod: "^4.1.12",
    },
    devDependencies: {
      ...(pkg.devDependencies || {}),
      eslint: "^9.39.1",
      globals: "^16.5.0",
    },
  }));

  upsertFile(
    backendFiles,
    "eslint.config.js",
    `import js from "@eslint/js";
import globals from "globals";

export default [
  {
    ignores: ["dist", "node_modules"],
  },
  {
    files: ["**/*.js"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      ...js.configs.recommended.rules,
      "no-unused-vars": ["warn", { argsIgnorePattern: "^_" }],
    },
  },
];
`,
  );

  upsertFile(
    backendFiles,
    "src/scripts/db-setup.js",
    `import fs from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const schemaPath = path.resolve("src/db/schema.sql");

async function main() {
  const host = process.env.DB_HOST || "localhost";
  const port = Number(process.env.DB_PORT || 3306);
  const user = process.env.DB_USER || "root";
  const password = process.env.DB_PASSWORD || "";
  const database = process.env.DB_NAME || "app_db";

  const serverConnection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
  });

  await serverConnection.query('CREATE DATABASE IF NOT EXISTS \`' + database + '\`');
  await serverConnection.end();

  const dbConnection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    database,
    multipleStatements: true,
  });

  const schemaSql = await fs.readFile(schemaPath, "utf8");
  const statements = schemaSql
    .split(/;\\s*(?:\\r?\\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);

  for (const statement of statements) {
    await dbConnection.query(statement);
  }

  await dbConnection.end();
  console.log("Database " + database + " is ready.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
`,
  );
}

function ensureAuthRouteGuards(frontendFiles) {
  if (!getFile(frontendFiles, "src/lib/api.js")) {
    upsertFile(
      frontendFiles,
      "src/lib/api.js",
      `import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
  withCredentials: true,
});

export default api;
`,
    );
  }

  if (!getFile(frontendFiles, "src/App.jsx")) {
    upsertFile(
      frontendFiles,
      "src/App.jsx",
      `import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

function Placeholder() {
  return <div className="p-6">App generated successfully.</div>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Placeholder />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
`,
    );
  }
}

function ensureFrontendEnv(frontendFiles) {
  upsertFile(
    frontendFiles,
    ".env.example",
    "VITE_API_URL=http://localhost:5000\n",
  );
}

function ensureDefaultExportInPageContent(file) {
  if (!file || typeof file.content !== "string") {
    return;
  }
  if (/export\s+default\s+/m.test(file.content)) {
    return;
  }
  const match = file.content.match(/function\s+([A-Z][A-Za-z0-9_]*)\s*\(/);
  if (match) {
    file.content = `${file.content.trim()}\n\nexport default ${match[1]};\n`;
  }
}

function buildLayoutContent(navigationItems) {
  return `import { Link, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

const navItems = ${JSON.stringify(navigationItems)};

export default function Layout() {
  const location = useLocation();
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[var(--color-background)] text-[var(--color-text)]">
      <header className="border-b border-[var(--color-border)] bg-[var(--color-surface)]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-xl font-semibold tracking-wide">
            App
          </Link>
          <nav className="flex items-center gap-3">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={location.pathname === item.to ? "font-semibold text-[var(--color-primary)]" : "text-[var(--color-muted)]"}
              >
                {item.label}
              </Link>
            ))}
            {user ? (
              <Link to="/logout" className="rounded-full bg-[var(--color-primary)] px-4 py-2 text-sm text-white">
                Logout
              </Link>
            ) : (
              <>
                <Link to="/login" className="text-[var(--color-muted)]">
                  Login
                </Link>
                <Link to="/register" className="rounded-full bg-[var(--color-primary)] px-4 py-2 text-sm text-white">
                  Register
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  );
}
`;
}

function buildProtectedRouteContent() {
  return `import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
`;
}

function buildPublicRouteContent(defaultPath) {
  return `import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function PublicRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="p-8">Loading...</div>;
  }

  if (user) {
    return <Navigate to="${defaultPath}" replace />;
  }

  return <Outlet />;
}
`;
}

function buildAuthContextContent() {
  return `import { createContext, useContext, useEffect, useState } from "react";
import api from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    api
      .get("/api/auth/me")
      .then((response) => {
        if (active) {
          setUser(response.data.user || response.data);
        }
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  async function login(payload) {
    const response = await api.post("/api/auth/login", payload);
    setUser(response.data.user || response.data);
    return response;
  }

  async function register(payload) {
    const response = await api.post("/api/auth/register", payload);
    setUser(response.data.user || response.data);
    return response;
  }

  async function logout() {
    await api.post("/api/auth/logout");
    setUser(null);
  }

  const value = {
    user,
    loading,
    setUser,
    login,
    register,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
`;
}

function buildApiContent() {
  return `import axios from "axios";

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000",
  withCredentials: true,
});

export default api;
`;
}

function buildIndexHtmlContent(appName) {
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${appName || "App"}</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>
`;
}

function buildHomePageContent(themeName) {
  return `import { Link } from "react-router-dom";

export default function Home() {
  return (
    <section className="space-y-6">
      <div className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-[var(--color-muted)]">${themeName}</p>
        <h1 className="mt-3 text-4xl font-semibold">Welcome</h1>
        <p className="mt-4 max-w-2xl text-[var(--color-muted)]">
          This project was generated from your prompt and includes authentication, protected routes, and a responsive interface.
        </p>
        <div className="mt-6 flex gap-3">
          <Link to="/register" className="rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">
            Create account
          </Link>
          <Link to="/login" className="rounded-full border border-[var(--color-border)] px-5 py-3">
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}
`;
}

function buildDashboardPageContent(architecture) {
  const tables = (architecture.tables || []).map((table) => table.name);
  const reports = (architecture.reports || []).map((report) => report.name);
  return `import { Link } from "react-router-dom";

const tableItems = ${JSON.stringify(tables)};
const reportItems = ${JSON.stringify(reports)};

export default function Dashboard() {
  return (
    <section className="space-y-8">
      <div className="grid gap-4 md:grid-cols-3">
        <article className="rounded-[1.75rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <p className="text-sm text-[var(--color-muted)]">Modules</p>
          <h2 className="mt-3 text-3xl font-semibold">{tableItems.length}</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Core data areas generated from your prompt.</p>
        </article>
        <article className="rounded-[1.75rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <p className="text-sm text-[var(--color-muted)]">Reports</p>
          <h2 className="mt-3 text-3xl font-semibold">{reportItems.length}</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Available summaries and business views.</p>
        </article>
        <article className="rounded-[1.75rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <p className="text-sm text-[var(--color-muted)]">Status</p>
          <h2 className="mt-3 text-3xl font-semibold">Ready</h2>
          <p className="mt-2 text-sm text-[var(--color-muted)]">Authentication, pages, and API wiring are in place.</p>
        </article>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
          <p className="text-sm uppercase tracking-[0.3em] text-[var(--color-muted)]">Overview</p>
          <h1 className="mt-3 text-4xl font-semibold">Dashboard</h1>
          <p className="mt-4 max-w-2xl text-[var(--color-muted)]">
            This dashboard gives users a meaningful landing page instead of an empty screen. Use the quick links and module list below to move into daily work.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/" className="rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">Home</Link>
            {reportItems.length > 0 ? (
              <Link to="/reports" className="rounded-full border border-[var(--color-border)] px-5 py-3">Reports</Link>
            ) : null}
          </div>
        </div>

        <div className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
          <h2 className="text-xl font-semibold">Available modules</h2>
          <ul className="mt-4 space-y-3 text-[var(--color-muted)]">
            {tableItems.map((item) => (
              <li key={item} className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">
                {item}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
`;
}

function buildLoginPageContent(defaultPath) {
  return `import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await login(form);
      navigate(location.state?.from?.pathname || "${defaultPath}", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Login failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
      <h1 className="text-3xl font-semibold">Welcome back</h1>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <input className="w-full rounded-2xl border border-[var(--color-border)] bg-white/5 px-4 py-3" placeholder="Username" type="text" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
        <input className="w-full rounded-2xl border border-[var(--color-border)] bg-white/5 px-4 py-3" placeholder="Password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        {error ? <p className="text-sm text-red-500">{error}</p> : null}
        <button disabled={submitting} className="w-full rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">
          {submitting ? "Signing in..." : "Login"}
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--color-muted)]">
        Need an account? <Link to="/register" className="text-[var(--color-primary)]">Register</Link>
      </p>
    </div>
  );
}
`;
}

function buildRegisterPageContent(defaultPath) {
  return `import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [form, setForm] = useState({ username: "", password: "" });
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      await register(form);
      navigate("${defaultPath}", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8">
      <h1 className="text-3xl font-semibold">Create account</h1>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <input className="w-full rounded-2xl border border-[var(--color-border)] bg-white/5 px-4 py-3" placeholder="Username" type="text" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} />
        <input className="w-full rounded-2xl border border-[var(--color-border)] bg-white/5 px-4 py-3" placeholder="Password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} />
        {error ? <p className="text-sm text-red-500">{error}</p> : null}
        <button disabled={submitting} className="w-full rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">
          {submitting ? "Creating account..." : "Register"}
        </button>
      </form>
      <p className="mt-4 text-sm text-[var(--color-muted)]">
        Already have an account? <Link to="/login" className="text-[var(--color-primary)]">Sign in</Link>
      </p>
    </div>
  );
}
`;
}

function buildNotFoundPageContent() {
  return `import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-10 text-center">
      <p className="text-sm uppercase tracking-[0.3em] text-[var(--color-muted)]">404</p>
      <h1 className="mt-3 text-4xl font-semibold">Page not found</h1>
      <p className="mt-4 text-[var(--color-muted)]">The page you requested does not exist.</p>
      <Link to="/" className="mt-6 inline-flex rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">
        Go home
      </Link>
    </div>
  );
}
`;
}

function buildLogoutPageContent() {
  return `import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

export default function Logout() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  useEffect(() => {
    logout().finally(() => navigate("/login", { replace: true }));
  }, [logout, navigate]);

  return <div className="p-8">Signing you out...</div>;
}
`;
}

function buildFallbackPageContent(page, architecture) {
  const pageName = page.name || "Page";
  const safeDescription = page.description || `${pageName} page`;
  const normalizedName =
    `${page.name || ""} ${page.path || ""} ${safeDescription}`.toLowerCase();
  const relatedTables = (architecture.tables || [])
    .filter(
      (table) =>
        normalizedName.includes(table.name.toLowerCase().replace(/_/g, " ")) ||
        normalizedName.includes(table.name.toLowerCase()),
    )
    .slice(0, 4);
  const relatedRoutes = (architecture.routes || [])
    .filter((route) => route.path !== page.path)
    .slice(0, 5);
  const quickLinks = [];
  if (page.auth) {
    quickLinks.push({ label: "Dashboard", to: "/dashboard" });
    quickLinks.push({ label: "Logout", to: "/logout" });
  } else {
    quickLinks.push({ label: "Login", to: "/login" });
    quickLinks.push({ label: "Register", to: "/register" });
  }
  if (page.path !== "/") {
    quickLinks.unshift({ label: "Home", to: "/" });
  }

  return `import { Link } from "react-router-dom";

const relatedTables = ${JSON.stringify(
    relatedTables.map((table) => ({
      name: table.name,
      purpose: table.purpose,
    })),
    null,
    2,
  )};
const relatedRoutes = ${JSON.stringify(
    relatedRoutes.map((route) => ({
      method: route.method,
      path: route.path,
      description: route.description,
    })),
    null,
    2,
  )};
const quickLinks = ${JSON.stringify(quickLinks, null, 2)};

export default function ${getPageComponentName(page)}() {
  return (
    <section className="space-y-8">
      <div className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-8 shadow-sm">
        <p className="text-sm uppercase tracking-[0.3em] text-[var(--color-muted)]">${page.path}</p>
        <h1 className="mt-3 text-4xl font-semibold">${pageName}</h1>
        <p className="mt-4 max-w-3xl text-[var(--color-muted)]">${safeDescription}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          {quickLinks.map((link) => (
            <Link key={link.to} to={link.to} className="rounded-full bg-[var(--color-primary)] px-5 py-3 text-white">
              {link.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <article className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <h2 className="text-xl font-semibold">What this page does</h2>
          <p className="mt-3 text-[var(--color-muted)]">
            This page was generated to match the supplied prompt and should not be an empty shell. It gives the app a clear entry point, helpful navigation, and visible structure.
          </p>
          <ul className="mt-5 space-y-3 text-sm text-[var(--color-muted)]">
            <li className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">Uses the prompt-specific title and route.</li>
            <li className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">Keeps the auth flow and navigation consistent.</li>
            <li className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">Shows supporting content even when the AI response is weak.</li>
          </ul>
        </article>

        <article className="rounded-[2rem] border border-[var(--color-border)] bg-[var(--color-surface)] p-6">
          <h2 className="text-xl font-semibold">Related data</h2>
          <div className="mt-4 space-y-3">
            {relatedTables.length > 0 ? relatedTables.map((table) => (
              <div key={table.name} className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">
                <p className="font-medium">{table.name}</p>
                <p className="text-sm text-[var(--color-muted)]">{table.purpose || "Table generated from the prompt."}</p>
              </div>
            )) : (
              <div className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3 text-sm text-[var(--color-muted)]">
                No closely related table was detected, so this page shows a generic but usable structure.
              </div>
            )}
          </div>

          <h3 className="mt-6 text-lg font-semibold">Helpful routes</h3>
          <div className="mt-4 space-y-3 text-sm text-[var(--color-muted)]">
            {relatedRoutes.length > 0 ? relatedRoutes.map((route) => (
              <div key={route.path} className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3">
                <p className="font-medium">{route.method} {route.path}</p>
                <p>{route.description || "Generated route"}</p>
              </div>
            )) : (
              <div className="rounded-2xl bg-[var(--color-surface-alt)] px-4 py-3 text-sm text-[var(--color-muted)]">
                No additional routes were supplied.
              </div>
            )}
          </div>
        </article>
      </div>
    </section>
  );
}
`;
}

function buildAppContent(architecture) {
  const pages = architecture.pages.filter((page) => page.path !== "*");
  const protectedPages = pages.filter(
    (page) => page.auth && page.path !== "/logout",
  );
  const publicPages = pages.filter(
    (page) => !page.auth && !["/", "/logout"].includes(page.path),
  );
  const imports = [
    `import { Navigate, Route, Routes } from "react-router-dom";`,
    `import Layout from "./components/Layout";`,
    `import ProtectedRoute from "./components/ProtectedRoute";`,
    `import PublicRoute from "./components/PublicRoute";`,
  ];

  const pageImports = architecture.pages.map((page) => {
    const componentName = getPageComponentName(page);
    return `import ${componentName} from "./pages/${componentName}.jsx";`;
  });

  const protectedRoutes = protectedPages
    .map(
      (page) =>
        `              <Route path="${page.path}" element={<${getPageComponentName(page)} />} />`,
    )
    .join("\n");
  const publicRoutes = publicPages
    .map(
      (page) =>
        `              <Route path="${page.path}" element={<${getPageComponentName(page)} />} />`,
    )
    .join("\n");

  return `${[...imports, ...pageImports].join("\n")}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route element={<PublicRoute />}>
${publicRoutes}
        </Route>
        <Route element={<ProtectedRoute />}>
          <Route path="/logout" element={<Logout />} />
${protectedRoutes}
        </Route>
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="/home" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
`;
}

function buildMainContent() {
  return `import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/globals.css";
import App from "./App.jsx";
import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
`;
}

function buildThemeStyles(architecture) {
  const colors = architecture.theme?.colors || {};
  const fonts = architecture.theme?.fonts || buildFontTheme();
  const googleFonts = [...new Set([fonts.heading, fonts.body])]
    .map((font) => font.trim().replace(/\s+/g, "+"))
    .join("&family=");
  return `@import url("https://fonts.googleapis.com/css2?family=${googleFonts}:wght@400;500;600;700;800&display=swap");
@import "tailwindcss";

:root {
  --color-background: ${colors.background || "#f7f5ef"};
  --color-surface: ${colors.surface || "#fffdf8"};
  --color-surface-alt: ${colors.surfaceAlt || "#efe8db"};
  --color-text: ${colors.text || "#1c1917"};
  --color-muted: ${colors.muted || "#6b7280"};
  --color-primary: ${colors.primary || "#0f766e"};
  --color-secondary: ${colors.secondary || "#b45309"};
  --color-accent: ${colors.accent || "#1d4ed8"};
  --color-border: ${colors.border || "#d6d3d1"};
  --font-heading: "${fonts.heading}", sans-serif;
  --font-body: "${fonts.body}", sans-serif;
}

* {
  box-sizing: border-box;
}

html, body, #root {
  min-height: 100%;
}

body {
  margin: 0;
  background:
    radial-gradient(circle at top left, color-mix(in srgb, var(--color-secondary) 16%, transparent), transparent 30%),
    linear-gradient(180deg, var(--color-background), color-mix(in srgb, var(--color-background) 82%, white));
  color: var(--color-text);
  font-family: var(--font-body);
}

h1, h2, h3, h4, h5, h6 {
  font-family: var(--font-heading);
}

a {
  color: inherit;
  text-decoration: none;
}

button, input, select, textarea {
  font: inherit;
}
`;
}

function ensurePageFiles(frontendFiles, architecture) {
  const protectedPages = architecture.pages.filter(
    (page) => page.auth && page.path !== "/logout" && page.path !== "*",
  );
  const postAuthPath = protectedPages[0]?.path || "/";
  architecture.pages.forEach((page) => {
    const componentName = getPageComponentName(page);
    const filePath = `src/pages/${componentName}.jsx`;
    const existing = getFile(frontendFiles, filePath);
    if (!existing || !hasMeaningfulContent(existing.content)) {
      upsertFile(
        frontendFiles,
        filePath,
        buildFallbackPageContent(page, architecture),
      );
      return;
    }
    ensureDefaultExportInPageContent(existing);
  });

  upsertFile(
    frontendFiles,
    "src/pages/Home.jsx",
    buildHomePageContent(architecture.theme?.name || "Theme"),
  );
  upsertFile(
    frontendFiles,
    "src/pages/Dashboard.jsx",
    buildDashboardPageContent(architecture),
  );
  upsertFile(
    frontendFiles,
    "src/pages/Login.jsx",
    buildLoginPageContent(postAuthPath),
  );
  upsertFile(
    frontendFiles,
    "src/pages/Register.jsx",
    buildRegisterPageContent(postAuthPath),
  );
  upsertFile(frontendFiles, "src/pages/Logout.jsx", buildLogoutPageContent());
  upsertFile(
    frontendFiles,
    "src/pages/NotFound.jsx",
    buildNotFoundPageContent(),
  );
}

function ensureFrontendShell(frontendFiles, architecture) {
  const navigationItems = architecture.pages
    .filter((page) => page.path !== "*" && page.path !== "/logout")
    .slice(0, 6)
    .map((page) => ({ to: page.path, label: page.name }));
  const protectedPages = architecture.pages.filter(
    (page) => page.auth && page.path !== "/logout" && page.path !== "*",
  );
  const postAuthPath = protectedPages[0]?.path || "/";
  upsertFile(
    frontendFiles,
    "index.html",
    buildIndexHtmlContent(architecture.appName || "App"),
  );
  upsertFile(frontendFiles, "src/lib/api.js", buildApiContent());
  upsertFile(
    frontendFiles,
    "src/contexts/AuthContext.jsx",
    buildAuthContextContent(),
  );
  upsertFile(
    frontendFiles,
    "src/components/Layout.jsx",
    buildLayoutContent(navigationItems),
  );
  upsertFile(
    frontendFiles,
    "src/components/ProtectedRoute.jsx",
    buildProtectedRouteContent(),
  );
  upsertFile(
    frontendFiles,
    "src/components/PublicRoute.jsx",
    buildPublicRouteContent(postAuthPath),
  );
  upsertFile(frontendFiles, "src/App.jsx", buildAppContent(architecture));
  upsertFile(frontendFiles, "src/main.jsx", buildMainContent());
  upsertFile(
    frontendFiles,
    "src/styles/globals.css",
    buildThemeStyles(architecture),
  );
}

function buildMermaidErdFromArchitecture(architecture) {
  const lines = ["flowchart LR"];
  const entities = architecture.tables || [];
  entities.forEach((table, index) => {
    const entityId = `E${index + 1}`;
    lines.push(`  ${entityId}["${table.name}"]`);
    const relationshipId = `${entityId}R`;
    lines.push(`  ${relationshipId}{"${table.purpose || "stores"}"}`);
    lines.push(`  ${entityId} --- ${relationshipId}`);
    table.columns.slice(0, 8).forEach((column, columnIndex) => {
      const attrId = `${entityId}A${columnIndex + 1}`;
      const label = `${column.name}${column.primaryKey ? " (PK)" : column.references?.table ? " (FK)" : ""}`;
      lines.push(`  ${attrId}(("${label}"))`);
      lines.push(`  ${entityId} --- ${attrId}`);
      if (column.references?.table) {
        const targetIndex = entities.findIndex(
          (candidate) => candidate.name === column.references.table,
        );
        if (targetIndex >= 0) {
          lines.push(`  ${relationshipId} --- E${targetIndex + 1}`);
        }
      }
    });
  });
  return lines.join("\n");
}

function buildReadmeWithDiagram(readme, diagram) {
  const clean = readme
    .replace(/^```(?:md|markdown)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const erdSection = `## ERD\n\n\`\`\`mermaid\n${diagram}\n\`\`\`\n`;
  if (/##\s+ERD/i.test(clean)) {
    return clean;
  }
  return `${clean}\n\n${erdSection}`.trim();
}

function commandExists(command) {
  try {
    execSync(
      process.platform === "win32"
        ? `where ${command}`
        : `command -v ${command}`,
      {
        stdio: "pipe",
      },
    );
    return true;
  } catch {
    return false;
  }
}

function createDatabaseAndSchema({ root, dbName, useSequelize, envConfig }) {
  const mysqlArgs = `-h ${envConfig.host} -P ${envConfig.port} -u ${envConfig.user}`;
  const execOptions = {
    cwd: root,
    stdio: "pipe",
    env: {
      ...process.env,
      ...(envConfig.password ? { MYSQL_PWD: envConfig.password } : {}),
    },
  };
  execSync(
    `mysql ${mysqlArgs} -e "CREATE DATABASE IF NOT EXISTS \\\`${dbName}\\\`;"`,
    execOptions,
  );
  if (!useSequelize) {
    const schemaPath = path.join(root, "backend", "src", "db", "schema.sql");
    execSync(`mysql ${mysqlArgs} ${dbName} < "${schemaPath}"`, execOptions);
  }
}

function getThemeDirections() {
  return [
    "editorial warm neutrals with bold serif headings",
    "clean industrial blue and slate dashboard styling",
    "earthy civic look with sand, green, and structured cards",
    "retro terminal-inspired palette with modern spacing",
    "minimal luxury cream and charcoal interface",
    "bright energetic coral and teal workspace theme",
  ];
}

function getArchitecturePrompt() {
  return `You are a senior product architect.
Return only valid JSON with this shape:
{
  "appName": "string",
  "databaseName": "string",
  "description": "string",
  "theme": {
    "name": "string",
    "direction": "string",
    "fonts": { "heading": "string", "body": "string" },
    "colors": {
      "background": "hex",
      "surface": "hex",
      "surfaceAlt": "hex",
      "text": "hex",
      "muted": "hex",
      "primary": "hex",
      "secondary": "hex",
      "accent": "hex",
      "border": "hex"
    }
  },
  "tables": [
    {
      "name": "string",
      "purpose": "string",
      "columns": [
        {
          "name": "string",
          "type": "INT|VARCHAR(n)|TEXT|BOOLEAN|DECIMAL(m,d)|DATETIME|DATE|TIMESTAMP",
          "primaryKey": false,
          "autoIncrement": false,
          "notNull": true,
          "unique": false,
          "default": null,
          "references": { "table": "string", "column": "string" }
        }
      ]
    }
  ],
  "routes": [
    {
      "method": "GET|POST|PUT|DELETE",
      "path": "/api/...",
      "auth": true,
      "description": "string",
      "requestFields": ["field"]
    }
  ],
  "pages": [
    {
      "name": "string",
      "path": "/route",
      "auth": true,
      "description": "string"
    }
  ],
  "reports": [
    {
      "name": "string",
      "description": "string",
      "fields": ["field"]
    }
  ],
  "features": ["string"]
}
Rules:
- Match the user's prompt closely. Do not add extra business modules, dashboards, analytics, chat, notifications, audit logs, or settings unless the prompt clearly asks for them.
- Keep the schema minimal and practical.
- If the prompt includes login or authentication, include only one minimal auth table for session login.
- Always include pages for Home (/), Login (/login), Register (/register), Logout (/logout), and a 404 fallback (*).
- If the prompt asks for CRUD, include concrete pages and routes that support create, read, update, and delete for the relevant resources.
- Include one useful protected dashboard page with summary cards and quick actions.
- Pick custom Google Fonts for heading and body fonts.
- Use snake_case for database table and column names.
- Use concise page names based on what the user asked for.
- Every route and page must directly support the prompt requirements.
- Choose one distinct visual theme direction and provide colors/fonts for it.`;
}

function getBackendSystemPrompt(useSequelize) {
  if (useSequelize) {
    return `You generate simple production-ready code.
Return only valid JSON: { "files": [ { "path": "relative/path", "content": "file contents" } ] }
Stack:
- Node.js
- Express
- MySQL
- Sequelize
- express-session
- bcryptjs
- cors
- dotenv
- zod
Rules:
- Use ES modules.
- No comments in generated code.
- Keep code readable and not over-engineered.
- Use normal multiline formatting. Do not compress entire files onto one line.
- Use plain JavaScript only. Never write TypeScript syntax, types, interfaces, generics, as-assertions, or typed Express handlers.
- Use express-session authentication with secure session handling and a me endpoint.
- Configure cors with origin from CLIENT_URL and credentials: true.
- Configure sessions in a way that works with the generated frontend, including cookie settings and express.json/express.urlencoded middleware.
- Prevent unauthenticated access to protected endpoints.
- For authentication, use username and password only. Never require email for register or login.
- Never pass undefined values to SQL queries. Validate request bodies first and reject missing required auth fields with a 400 response.
- Include only code required by the supplied schema and pages.
- Implement complete CRUD only where routes request it.
- When CRUD is requested for a resource, generate controllers and routes for create, list, get, update, and delete for that resource.
- Include package.json, eslint.config.js, src/index.js, src/app.js, src/config/db.js, src/models, src/controllers, src/routes, src/middleware/auth.js, src/middleware/error.js, src/scripts/db-setup.js.
- Ensure login and logout work with sessions, not JWT.`;
  }
  return `You generate simple production-ready code.
Return only valid JSON: { "files": [ { "path": "relative/path", "content": "file contents" } ] }
Stack:
- Node.js
- Express
- MySQL
- mysql2/promise
- express-session
- bcryptjs
- cors
- dotenv
- zod
Rules:
- Use ES modules.
- No comments in generated code.
- Keep code readable and not over-engineered.
- Use normal multiline formatting. Do not compress entire files onto one line.
- Use plain JavaScript only. Never write TypeScript syntax, types, interfaces, generics, as-assertions, or typed Express handlers.
- Use express-session authentication with withCredentials support.
- Configure cors with origin from CLIENT_URL and credentials: true.
- Configure sessions in a way that works with the generated frontend, including cookie settings and express.json/express.urlencoded middleware.
- Prevent unauthenticated access to protected endpoints.
- Include only code required by the supplied schema and pages.
- Implement complete CRUD only where routes request it.
- When CRUD is requested for a resource, generate controllers and routes for create, list, get, update, and delete for that resource.
- Include package.json, eslint.config.js, src/index.js, src/app.js, src/config/db.js, src/db/schema.sql, src/controllers, src/routes, src/middleware/auth.js, src/middleware/error.js, src/scripts/db-setup.js.
- SQL must match the supplied tables exactly.
- Ensure login and logout work with sessions, not JWT.`;
}

function getFrontendSystemPrompt() {
  return `You generate simple, polished frontend code.
Return only valid JSON: { "files": [ { "path": "relative/path", "content": "file contents" } ] }
Stack:
- Vite
- React 19
- React Router v7
- axios
- Tailwind CSS v4 with @tailwindcss/vite
Rules:
- No comments in generated code.
- Keep code readable and not over-engineered.
- Use normal multiline formatting. Do not compress entire files onto one line.
- Use plain JavaScript only. Never write TypeScript syntax, types, interfaces, generics, or as-assertions.
- The UI theme must follow the provided theme object and look distinct, not generic.
- Use responsive layouts and vary the visual treatment based on the theme.
- Choose intentional form placement and page composition. Good options include a centered card, split-screen hero, editorial side panel, offset floating form, or horizontal content-plus-form layout.
- Generate pages directly from the supplied pages list.
- Use session auth with axios { withCredentials: true }.
- Always emit axios config with withCredentials set to true as a boolean property, never as a bare identifier.
- Read the backend URL from import.meta.env.VITE_API_URL.
- Login page must submit only username and password.
- Register page must submit only username and password to /api/auth/register.
- Login page must redirect away when already authenticated.
- Register page must redirect on success.
- Protected pages must redirect to login when not authenticated.
- Logout must destroy the session and navigate to login.
- Export every page component with export default.
- Use custom Google Fonts that match the theme.
- The dashboard must be meaningful, with summary cards, quick actions, and recent or helpful content instead of an empty screen.
- If the prompt requires CRUD for a resource, the UI for that resource must include aligned forms, listing, and edit/delete actions matching the backend routes.
- src/main.jsx must wrap the app exactly in StrictMode, BrowserRouter, and AuthProvider.
- Do not wrap BrowserRouter or AuthProvider inside App.jsx.
- index.html must load /src/main.jsx, never /main.jsx.
- Keep imports valid. Never generate invalid identifiers like import 404 from "./pages/404.jsx".
- Use src/contexts/AuthContext.jsx, not src/lib/AuthContext.jsx.
- Include package.json, eslint.config.js, .env.example, index.html, vite.config.js, src/main.jsx, src/App.jsx, src/lib/api.js, src/contexts/AuthContext.jsx, src/styles/globals.css, shared layout/components, and one page file per supplied page.
- Tailwind v4 setup must use @tailwindcss/vite and @import "tailwindcss".`;
}

function getReadmeSystemPrompt() {
  return `Write a concise professional README in markdown only.
Rules:
- Match the generated app exactly.
- Do not invent features or endpoints.
- Include setup for MySQL, express-session, and Tailwind CSS v4.
- Include a short ERD section in README and mention that the diagram uses entity rectangles, attribute ovals, relationship diamonds, and connector lines.
- Keep examples practical and short.`;
}

function buildRootPackage(projectName) {
  return {
    name: projectName,
    version: "1.0.0",
    private: true,
    scripts: {
      dev: 'concurrently "npm run dev --prefix backend" "npm run dev --prefix frontend"',
      "dev:backend": "npm run dev --prefix backend",
      "dev:frontend": "npm run dev --prefix frontend",
      build: "npm run build --prefix frontend",
    },
    devDependencies: {
      concurrently: "^9.1.2",
    },
  };
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const result = { projectName: "", skipInstall: false, help: false };
  for (const arg of args) {
    if (arg === "--help" || arg === "-h") {
      result.help = true;
    } else if (arg === "--skip-install") {
      result.skipInstall = true;
    } else if (!result.projectName) {
      result.projectName = arg;
    }
  }
  return result;
}

function printHelp() {
  p("Usage:");
  p("  npm create caleb@latest my-app");
  p("  npx create-caleb my-app");
  p("");
  p("Options:");
  p("  --skip-install   Generate files without running npm install");
  p("  --help           Show help");
}

function installDependencies(label, cwd) {
  startSpin(`Installing ${label}`);
  try {
    execSync("npm install --no-fund --no-audit", { cwd, stdio: "pipe" });
    stopSpin(`${label} ready`);
    return true;
  } catch (error) {
    failSpin(`${label} install failed`);
    p(`  ${t(YE, `Run npm install manually in ${cwd}`)}`);
    const details = String(
      error.stderr || error.stdout || error.message || "",
    ).trim();
    if (details) {
      p(`  ${t(D, details)}`);
    }
    return false;
  }
}

async function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    printHelp();
    return;
  }

  banner();

  p(t(D, "  Step 1 of 6 — Project setup\n"));
  let projectName = args.projectName || (await ask("Project name:"));
  projectName = sanitizeProjectName(projectName);
  if (!projectName) {
    p(t(RE, "  X  Project name is required"));
    process.exit(1);
  }

  const root = path.resolve(process.cwd(), projectName);
  if (fs.existsSync(root)) {
    p(t(RE, `  X  Directory "${projectName}" already exists`));
    process.exit(1);
  }

  p("");
  p(t(D, "  Step 2 of 6 — Describe your app\n"));
  p(
    t(
      D,
      "  Be specific about entities, fields, pages, reports, and who uses the system.\n",
    ),
  );
  const appPrompt = await ask("Describe your app:");
  if (!appPrompt) {
    p(t(RE, "  X  Description is required"));
    process.exit(1);
  }

  p("");
  p(t(D, "  Step 3 of 6 — Database driver\n"));
  const dbChoice = await choose("How should the backend talk to MySQL?", [
    {
      label: "Sequelize ORM",
      hint: "models and associations",
      value: "sequelize",
    },
    {
      label: "Raw SQL (mysql2)",
      hint: "direct queries and simple control",
      value: "raw",
    },
  ]);
  const useSequelize = dbChoice.value === "sequelize";

  p("");
  p(t(D, "  Step 4 of 6 — AI provider keys\n"));
  const groqKeys = resolveGroqKeys();
  const geminiKeys = resolveGeminiKeys();
  const openRouterKeys = resolveOpenRouterKeys();
  if (groqKeys.length > 0) {
    p(
      t(
        GR,
        `  OK  ${groqKeys.length} Groq key${groqKeys.length === 1 ? "" : "s"} loaded`,
      ),
    );
  }
  if (geminiKeys.length > 0) {
    p(
      t(
        GR,
        `  OK  ${geminiKeys.length} Gemini key${geminiKeys.length === 1 ? "" : "s"} loaded`,
      ),
    );
  }
  if (openRouterKeys.length > 0) {
    p(
      t(
        GR,
        `  OK  ${openRouterKeys.length} OpenRouter key${openRouterKeys.length === 1 ? "" : "s"} loaded`,
      ),
    );
  }
  if (
    groqKeys.length === 0 &&
    geminiKeys.length === 0 &&
    openRouterKeys.length === 0
  ) {
    p(
      t(
        YE,
        "  No AI provider key is configured. Add GROQ_API_KEY, GEMINI_API_KEY, or OPENROUTER_API_KEY.\n",
      ),
    );
    const pastedKey = await ask("Paste a Groq, Gemini, or OpenRouter API key:");
    if (pastedKey) {
      const normalizedKey = pastedKey.trim();
      process.env.GROQ_API_KEY = normalizedKey;
      process.env.GEMINI_API_KEY = normalizedKey;
      process.env.OPENROUTER_API_KEY = normalizedKey;
    }
  }
  if (
    groqKeys.length === 0 &&
    geminiKeys.length === 0 &&
    openRouterKeys.length === 0
  ) {
    p(t(RE, "  X  At least one AI provider key is required"));
    process.exit(1);
  }

  p("");
  p(t(D, "  Step 5 of 6 — Confirm\n"));
  p(`  ${t(B, "Project:")}  ${t(CY, projectName)}`);
  p(
    `  ${t(B, "Stack:")}    Express · MySQL · ${useSequelize ? "Sequelize" : "mysql2"} · React · Tailwind CSS v4`,
  );
  p(`  ${t(B, "Auth:")}     express-session`);
  p(`  ${t(B, "Prompt:")}   ${t(D, appPrompt)}`);
  p("");
  const approved = await confirm("Generate project?");
  if (!approved) {
    p(t(YE, "  Cancelled."));
    return;
  }

  const autoCreateDb = await confirm(
    "Create the MySQL database automatically if mysql is installed?",
    false,
  );
  const dbConfig = {
    host: "localhost",
    port: "3306",
    user: "root",
    password: "",
  };
  if (autoCreateDb) {
    dbConfig.host = await ask("MySQL host:", dbConfig.host);
    dbConfig.port = await ask("MySQL port:", dbConfig.port);
    dbConfig.user = await ask("MySQL user:", dbConfig.user);
    dbConfig.password = await ask("MySQL password (leave blank if none):", "");
  }

  p("");
  p(t(B, "  Step 6 of 6 — AI generation + file writing\n"));

  const architecture = ensureArchitectureDefaults(
    await callWithFallback({
      system: getArchitecturePrompt(),
      user: `Project name: ${projectName}
User prompt: ${appPrompt}
Preferred database driver: ${useSequelize ? "sequelize" : "raw sql"}
Theme directions to choose from: ${getThemeDirections().join("; ")}`,
      spinLabel: "Designing architecture",
      jsonShape:
        "{ appName, databaseName, theme, tables, routes, pages, reports, features }",
    }),
  );

  p(
    `  ${t(D, "Tables:  " + architecture.tables.map((table) => table.name).join(", "))}`,
  );
  p(`  ${t(D, "Routes:  " + architecture.routes.length + " endpoints")}`);
  p(
    `  ${t(D, "Pages:   " + architecture.pages.map((page) => page.name).join(", "))}`,
  );
  p(`  ${t(D, "Theme:   " + architecture.theme.name)}`);
  p("");

  const backendFiles = normalizeFileList(
    await callWithFallback({
      system: getBackendSystemPrompt(useSequelize),
      user: `Project name: ${projectName}
Database name: ${architecture.databaseName || projectName.replace(/-/g, "_")}
Description: ${architecture.description}
Theme: ${JSON.stringify(architecture.theme)}
Tables: ${JSON.stringify(architecture.tables, null, 2)}
Routes: ${JSON.stringify(architecture.routes, null, 2)}
Pages: ${JSON.stringify(architecture.pages, null, 2)}
Reports: ${JSON.stringify(architecture.reports || [], null, 2)}`,
      spinLabel: "Generating backend",
      jsonShape: "{ files: [{ path, content }] }",
    }),
  );

  const frontendFiles = normalizeFileList(
    await callWithFallback({
      system: getFrontendSystemPrompt(),
      user: `Project name: ${projectName}
App description: ${architecture.description}
Theme: ${JSON.stringify(architecture.theme, null, 2)}
Pages: ${JSON.stringify(architecture.pages, null, 2)}
Routes: ${JSON.stringify(architecture.routes, null, 2)}
Features: ${JSON.stringify(architecture.features || [], null, 2)}
Reports: ${JSON.stringify(architecture.reports || [], null, 2)}`,
      spinLabel: "Generating frontend",
      jsonShape: "{ files: [{ path, content }] }",
    }),
  );

  ensureBackendPackage(backendFiles);
  ensureFrontendPackage(frontendFiles);
  ensureFrontendEnv(frontendFiles);
  ensureAuthRouteGuards(frontendFiles);
  ensurePageFiles(frontendFiles, architecture);
  ensureFrontendShell(frontendFiles, architecture);

  const erdBody = buildMermaidErdFromArchitecture(architecture);

  const readme = await callWithFallback({
    system: getReadmeSystemPrompt(),
    user: `Project name: ${projectName}
Description: ${architecture.description}
Database: ${architecture.databaseName || projectName.replace(/-/g, "_")}
Theme: ${architecture.theme.name} - ${architecture.theme.direction}
Stack: Node.js, Express, MySQL, ${useSequelize ? "Sequelize" : "mysql2"}, express-session, React, Vite, Tailwind CSS v4
Tables: ${JSON.stringify(architecture.tables, null, 2)}
Routes: ${JSON.stringify(architecture.routes, null, 2)}
Pages: ${JSON.stringify(architecture.pages, null, 2)}
Reports: ${JSON.stringify(architecture.reports || [], null, 2)}`,
    spinLabel: "Generating README",
  });

  startSpin("Writing project files");
  try {
    for (const file of backendFiles) {
      await write(
        path.join(root, "backend", file.path.replace(/^backend\//, "")),
        file.content,
      );
    }

    for (const file of frontendFiles) {
      await write(
        path.join(root, "frontend", file.path.replace(/^frontend\//, "")),
        file.content,
      );
    }

    await write(
      path.join(root, "backend", ".env.example"),
      [
        "PORT=5000",
        "CLIENT_URL=http://localhost:5173",
        "SESSION_SECRET=change_this_to_a_long_random_string",
        "",
        "DB_HOST=localhost",
        "DB_PORT=3306",
        "DB_USER=root",
        "DB_PASSWORD=your_password",
        `DB_NAME=${(architecture.databaseName || projectName).replace(/[^a-zA-Z0-9_]/g, "_")}`,
        "",
      ].join("\n"),
    );
    await write(
      path.join(root, "backend", ".env"),
      [
        "PORT=5000",
        "CLIENT_URL=http://localhost:5173",
        "SESSION_SECRET=change_this_to_a_long_random_string",
        "",
        `DB_HOST=${dbConfig.host}`,
        `DB_PORT=${dbConfig.port}`,
        `DB_USER=${dbConfig.user}`,
        `DB_PASSWORD=${dbConfig.password}`,
        `DB_NAME=${(architecture.databaseName || projectName).replace(/[^a-zA-Z0-9_]/g, "_")}`,
        "",
      ].join("\n"),
    );
    await write(
      path.join(root, "frontend", ".env.example"),
      "VITE_API_URL=http://localhost:5000\n",
    );
    await write(
      path.join(root, "frontend", ".env"),
      "VITE_API_URL=http://localhost:5000\n",
    );

    if (
      !useSequelize &&
      !backendFiles.some((file) => file.path.endsWith("schema.sql"))
    ) {
      await write(
        path.join(root, "backend", "src", "db", "schema.sql"),
        buildSchemaSQL(architecture.tables),
      );
    }

    await write(
      path.join(root, "ERD.md"),
      `# ERD - ${architecture.appName}\n\n\`\`\`mermaid\n${erdBody}\n\`\`\`\n`,
    );
    await write(
      path.join(root, "README.md"),
      buildReadmeWithDiagram(readme, erdBody),
    );
    await write(path.join(root, "package.json"), buildRootPackage(projectName));
    stopSpin("All files written");
  } catch (error) {
    failSpin("Writing project files failed");
    throw error;
  }

  if (autoCreateDb) {
    p("");
    startSpin("Creating MySQL database");
    try {
      if (!commandExists("mysql")) {
        throw new Error("mysql command was not found on this machine");
      }
      createDatabaseAndSchema({
        root,
        dbName: (architecture.databaseName || projectName).replace(
          /[^a-zA-Z0-9_]/g,
          "_",
        ),
        useSequelize,
        envConfig: dbConfig,
      });
      stopSpin("MySQL database ready");
    } catch (error) {
      failSpin("Database setup failed");
      p(`  ${t(YE, error.message)}`);
    }
  }

  let rootInstalled = true;
  let backendInstalled = true;
  let frontendInstalled = true;
  if (!args.skipInstall) {
    p("");
    p(t(B, "  Installing dependencies\n"));
    rootInstalled = installDependencies("root tools", root);
    backendInstalled = installDependencies(
      "backend packages",
      path.join(root, "backend"),
    );
    frontendInstalled = installDependencies(
      "frontend packages",
      path.join(root, "frontend"),
    );
  }

  p("");
  p(t(BK + B + GR, `  ✨  ${projectName} is ready!  `));
  p("");
  p(`  ${t(B, "Next steps:")}`);
  p(`    ${t(CY, `cd ${projectName}`)}`);
  p(
    `    ${t(CY, "backend/.env and frontend/.env are already created")}  ${t(D, "review values if needed")}`,
  );
  if (!useSequelize && !autoCreateDb) {
    p(
      `    ${t(CY, "npm run db-setup --prefix backend")}  ${t(D, "create the database and tables")}`,
    );
  }
  p(`    ${t(CY, "npm run dev")}  ${t(D, "start backend and frontend")}`);
  p("");
  p(`  ${t(B, "Servers:")}`);
  p(`    ${t(MG, "Backend  ->")}  ${t(WH, "http://localhost:5000")}`);
  p(`    ${t(MG, "Frontend ->")}  ${t(WH, "http://localhost:5173")}`);
  p("");
  p(`  ${t(B, "Docs:")}`);
  p(`    ${t(CY, "README.md")}  ${t(D, "setup and API overview")}`);
  p(`    ${t(CY, "ERD.md")}     ${t(D, "database diagram")}`);
  p("");

  if (
    !args.skipInstall &&
    rootInstalled &&
    backendInstalled &&
    frontendInstalled
  ) {
    const startNow = await confirm("Start the project now?", true);
    if (startNow) {
      p("");
      p(t(B, "  Starting development servers\n"));
      execSync("npm run dev", { cwd: root, stdio: "inherit" });
    }
  }
}

main().catch((error) => {
  if (spinTimer) {
    clearInterval(spinTimer);
    spinTimer = null;
  }
  p(`\n${t(RE, "X  " + error.message)}`);
  if (String(error.message).toLowerCase().includes("json")) {
    p(t(YE, "  The AI returned invalid JSON twice. Run the command again."));
  }
  if (String(error.message).includes("401")) {
    p(t(YE, "  Check your GROQ_API_KEY at https://console.groq.com"));
  }
  process.exit(1);
});
