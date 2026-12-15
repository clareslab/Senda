import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";

import { parse } from "smol-toml";

const projectRoot = resolve(import.meta.dirname, "..", "..");

const NOTIFICATION_SLOTS = ["08:00", "14:00", "20:00", "22:00"];
const UTC_OFFSETS = [3, 2];
const RECOVERY_WINDOW_MINUTES = 30;

function readConfig() {
  return parse(readFileSync(resolve(projectRoot, "wrangler.toml"), "utf8"));
}

function cronExpressionFor(config, environment) {
  if (environment === "base") {
    return config.triggers?.crons?.[0];
  }

  return config.env?.[environment]?.triggers?.crons?.[0];
}

function parseCron(expression) {
  const fields = expression.trim().split(/\s+/);

  assert.equal(fields.length, 5, "expressão cron precisa de 5 campos");

  return {
    minutes: fields[0].split(",").map(Number),
    hours: fields[1].split(",").map(Number),
  };
}

test("a agenda do cron cobre os horários padronizados em todos os ambientes", () => {
  const config = readConfig();

  for (const environment of ["base", "staging", "production"]) {
    const expression = cronExpressionFor(config, environment);

    assert.ok(
      typeof expression === "string",
      `ambiente ${environment} sem cron configurado`,
    );

    const cron = parseCron(expression);

    for (const slot of NOTIFICATION_SLOTS) {
      const localHour = Number(slot.slice(0, 2));

      for (const offset of UTC_OFFSETS) {
        const utcHour = (localHour + offset) % 24;

        assert.ok(
          cron.hours.includes(utcHour),
          `ambiente ${environment}: horário ${slot} não está coberto no cron (UTC ${utcHour})`,
        );
      }
    }
  }
});

test("a agenda do cron mantém a janela de recuperação dentro do horário", () => {
  const config = readConfig();
  const cron = parseCron(cronExpressionFor(config, "base"));
  const expectedMinutes = [];

  for (let minute = 0; minute < RECOVERY_WINDOW_MINUTES; minute += 5) {
    expectedMinutes.push(minute);
  }

  assert.deepEqual(cron.minutes, expectedMinutes);
});

test("a agenda do cron executa menos vezes que o agendamento a cada cinco minutos", () => {
  const config = readConfig();
  const cron = parseCron(cronExpressionFor(config, "base"));
  const dailyInvocations = cron.minutes.length * cron.hours.length;

  assert.ok(dailyInvocations <= 48, `execuções diárias: ${dailyInvocations}`);
  assert.ok(dailyInvocations < 288, "esperava menos execuções que */5");
});
