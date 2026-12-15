import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const SMOKE_USER = {
  id: 987654321,
  first_name: "Smoke",
  last_name: "Teste",
  username: "smoke_teste",
};

const REQUEST_TIMEOUT_MS = 15000;

export function parseDevVars(content) {
  const vars = {};

  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separator = trimmed.indexOf("=");

    if (separator === -1) {
      continue;
    }

    vars[trimmed.slice(0, separator).trim()] = trimmed.slice(separator + 1).trim();
  }

  return vars;
}

export function buildInitData(
  botToken,
  user = SMOKE_USER,
  authDate = Math.floor(Date.now() / 1000),
) {
  const fields = {
    auth_date: String(authDate),
    query_id: "SMOKE_QUERY_ID",
    user: JSON.stringify(user),
  };

  const dataCheckString = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n");

  const secretKey = createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  return new URLSearchParams({ ...fields, hash }).toString();
}

async function request(baseUrl, path, init) {
  return fetch(`${baseUrl}${path}`, {
    ...init,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
}

export async function runSmokeChecks({ baseUrl, initData }) {
  const results = [];
  const failures = [];

  async function check(name, expectedStatus, path, init) {
    let response;

    try {
      response = await request(baseUrl, path, init);
    } catch (error) {
      failures.push(`${name}: requisição falhou (${error.message})`);
      results.push({ name, status: null, ok: false, detail: "" });
      return null;
    }

    const body = await response.text();
    let payload;

    try {
      payload = JSON.parse(body);
    } catch {
      payload = null;
    }

    const ok = response.status === expectedStatus;
    let detail = "";

    if (payload?.data?.token) {
      detail = ` token=${String(payload.data.token).length}chars`;
    } else if (payload?.error?.code) {
      detail = ` error=${payload.error.code}`;
    }

    if (!ok) {
      failures.push(
        `${name}: esperado ${expectedStatus}, recebido ${response.status}`,
      );
    }

    results.push({ name, status: response.status, ok, detail });

    return payload;
  }

  await check("GET /api/v1/live", 200, "/api/v1/live");
  await check("GET /api/v1/health", 200, "/api/v1/health");

  const session = await check(
    "POST /api/v1/auth/session",
    200,
    "/api/v1/auth/session",
    {
      method: "POST",
      headers: { "X-Telegram-Init-Data": initData },
    },
  );

  const token = session?.data?.token;

  if (!token) {
    failures.push("POST /api/v1/auth/session não retornou token");
  } else {
    await check("GET /api/v1/me", 200, "/api/v1/me", {
      headers: { Authorization: `Bearer ${token}` },
    });

    await check("PATCH /api/v1/me", 200, "/api/v1/me", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ onboardingCompleted: true }),
    });

    await check("PATCH /api/v1/me (payload inválido)", 400, "/api/v1/me", {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ onboardingCompleted: "sim" }),
    });

    await check("GET /api/v1/categories", 200, "/api/v1/categories", {
      headers: { Authorization: `Bearer ${token}` },
    });

    await check(
      "GET /api/v1/notifications/settings",
      200,
      "/api/v1/notifications/settings",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "PUT /api/v1/notifications/settings",
      200,
      "/api/v1/notifications/settings",
      {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          primaryEnabled: true,
          primaryTime: "20:00",
          secondaryEnabled: false,
          secondaryTime: "08:00",
        }),
      },
    );

    const library = await check(
      "GET /api/v1/habit-library",
      200,
      "/api/v1/habit-library",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    const categories = await check(
      "GET /api/v1/categories (payload)",
      200,
      "/api/v1/categories",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    const categoryId = categories?.data?.categories?.[0]?.id;
    const todayIso = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    if (!categoryId) {
      failures.push("GET /api/v1/categories não retornou categorias");
    } else {
      const habit = await check("POST /api/v1/habits", 201, "/api/v1/habits", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: "Hábito de smoke",
          categoryId,
          frequencyType: "DAILY",
          startDate: todayIso,
        }),
      });

      const habitId = habit?.data?.habit?.id;

      if (!habitId) {
        failures.push("POST /api/v1/habits não retornou o hábito criado");
      } else {
        await check("GET /api/v1/habits", 200, "/api/v1/habits", {
          headers: { Authorization: `Bearer ${token}` },
        });

        await check(
          "PATCH /api/v1/habits/:id",
          200,
          `/api/v1/habits/${habitId}`,
          {
            method: "PATCH",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ name: "Hábito de smoke editado" }),
          },
        );

        await check(
          "DELETE /api/v1/habits/:id",
          200,
          `/api/v1/habits/${habitId}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          },
        );

        const logHabit = await check(
          "POST /api/v1/habits (para registro)",
          201,
          "/api/v1/habits",
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${token}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              name: "Hábito de registro",
              categoryId,
              frequencyType: "DAILY",
              startDate: todayIso,
            }),
          },
        );

        const logHabitId = logHabit?.data?.habit?.id;

        if (!logHabitId) {
          failures.push("POST /api/v1/habits não retornou o hábito de registro");
        } else {
          await check(
            "PUT /api/v1/habits/:id/logs/:date",
            200,
            `/api/v1/habits/${logHabitId}/logs/${todayIso}`,
            {
              method: "PUT",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ status: "DONE" }),
            },
          );

          await check("GET /api/v1/daily-summary", 200, "/api/v1/daily-summary", {
            headers: { Authorization: `Bearer ${token}` },
          });

          await check(
            "GET /api/v1/calendar",
            200,
            "/api/v1/calendar",
            { headers: { Authorization: `Bearer ${token}` } },
          );

          await check(
            "DELETE /api/v1/habits/:id/logs/:date",
            200,
            `/api/v1/habits/${logHabitId}/logs/${todayIso}`,
            {
              method: "DELETE",
              headers: { Authorization: `Bearer ${token}` },
            },
          );
        }
      }
    }

    await check(
      "GET /api/v1/gamification/summary",
      200,
      "/api/v1/gamification/summary",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/gamification/history",
      200,
      "/api/v1/gamification/history",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check("GET /api/v1/achievements", 200, "/api/v1/achievements", {
      headers: { Authorization: `Bearer ${token}` },
    });

    await check("GET /api/v1/goals", 200, "/api/v1/goals", {
      headers: { Authorization: `Bearer ${token}` },
    });

    const goal = await check("POST /api/v1/goals", 201, "/api/v1/goals", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        title: "Meta de smoke",
        goalType: "WEEKLY",
        habitId: null,
        targetValue: 3,
        metric: "COMPLETIONS",
        periodStart: todayIso,
        periodEnd: todayIso,
      }),
    });

    const goalId = goal?.data?.goal?.id;

    if (!goalId) {
      failures.push("POST /api/v1/goals não retornou a meta criada");
    } else {
      await check("PATCH /api/v1/goals/:id", 200, `/api/v1/goals/${goalId}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ title: "Meta de smoke ajustada" }),
      });

      await check(
        "DELETE /api/v1/goals/:id",
        200,
        `/api/v1/goals/${goalId}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
    }

    await check(
      "GET /api/v1/analytics/overview",
      200,
      "/api/v1/analytics/overview?period=week",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/analytics/daily",
      200,
      "/api/v1/analytics/daily",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/analytics/habits",
      200,
      "/api/v1/analytics/habits",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/analytics/categories",
      200,
      "/api/v1/analytics/categories",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/analytics/weekly",
      200,
      "/api/v1/analytics/weekly",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    await check(
      "GET /api/v1/analytics/monthly",
      200,
      "/api/v1/analytics/monthly",
      { headers: { Authorization: `Bearer ${token}` } },
    );

    if (library?.data?.library?.length === 0) {
      failures.push("GET /api/v1/habit-library não retornou sugestões");
    }

    await check(
      "DELETE /api/v1/auth/session",
      200,
      "/api/v1/auth/session",
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );

    await check("GET /api/v1/me (sessão revogada)", 401, "/api/v1/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
  }

  await check(
    "POST /api/v1/telegram/webhook (segredo inválido)",
    401,
    "/api/v1/telegram/webhook",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Bot-Api-Secret-Token": "invalid-smoke-secret",
      },
      body: JSON.stringify({
        update_id: 1,
        message: {
          message_id: 1,
          chat: { id: SMOKE_USER.id, type: "private" },
          text: "/start",
        },
      }),
    },
  );

  return { results, failures };
}

function readArgument(name, fallback) {
  const index = process.argv.indexOf(name);

  if (index === -1 || index + 1 >= process.argv.length) {
    return fallback;
  }

  return process.argv[index + 1];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const baseUrl = readArgument(
    "--base-url",
    process.env.SMOKE_BASE_URL ?? "http://127.0.0.1:8787",
  );
  const varsPath = resolve(readArgument("--vars", ".dev.vars"));
  let botToken = "";

  try {
    const vars = parseDevVars(readFileSync(varsPath, "utf8"));
    botToken = vars.TELEGRAM_BOT_TOKEN ?? "";
  } catch {
    console.error(`Arquivo de variáveis locais não encontrado: ${varsPath}`);
    process.exit(1);
  }

  if (!botToken) {
    console.error("TELEGRAM_BOT_TOKEN não encontrado no arquivo de variáveis locais.");
    process.exit(1);
  }

  const { results, failures } = await runSmokeChecks({
    baseUrl,
    initData: buildInitData(botToken),
  });

  for (const result of results) {
    console.log(
      `${result.ok ? "PASS" : "FAIL"} ${result.name} -> ${result.status ?? "sem resposta"}${result.detail}`,
    );
  }

  if (failures.length > 0) {
    console.error(`Falhas: ${failures.join(" | ")}`);
    console.error(
      "Verifique se o Worker local está em execução (`npm run dev:worker`) e se as migrations locais foram aplicadas.",
    );
    process.exit(1);
  }

  console.log("Smoke test local concluído sem falhas.");
}
