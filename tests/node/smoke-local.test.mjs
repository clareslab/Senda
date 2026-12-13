import assert from "node:assert/strict";
import { test } from "node:test";

import { buildInitData, parseDevVars } from "../../scripts/smoke-local.mjs";

test("parseDevVars lê pares chave=valor e ignora comentários", () => {
  const vars = parseDevVars(
    ["# comentário", "TELEGRAM_BOT_TOKEN=replace_me", "", "OUTRO=valor"].join(
      "\n",
    ),
  );

  assert.equal(vars.TELEGRAM_BOT_TOKEN, "replace_me");
  assert.equal(vars.OUTRO, "valor");
});

test("buildInitData gera hash determinístico e detecta adulteração", () => {
  const user = { id: 42, first_name: "Ana" };
  const initData = buildInitData("bot-token-for-tests", user, 1700000000);
  const params = new URLSearchParams(initData);

  assert.equal(params.get("auth_date"), "1700000000");
  assert.equal(params.get("query_id"), "SMOKE_QUERY_ID");
  assert.match(params.get("hash") ?? "", /^[a-f0-9]{64}$/);

  const tampered = buildInitData(
    "bot-token-for-tests",
    { id: 43, first_name: "Ana" },
    1700000000,
  );

  assert.notEqual(
    new URLSearchParams(tampered).get("hash"),
    params.get("hash"),
  );
});

test("buildInitData produz hash diferente para tokens diferentes", () => {
  const first = new URLSearchParams(buildInitData("bot-token-a", undefined, 1700000000));
  const second = new URLSearchParams(buildInitData("bot-token-b", undefined, 1700000000));

  assert.notEqual(first.get("hash"), second.get("hash"));
});
