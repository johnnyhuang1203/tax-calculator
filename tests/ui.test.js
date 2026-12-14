import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");

test("首頁有 5 張以客戶問題呈現的大卡片", () => {
  const cards = [...html.matchAll(/<a class="qcard" href="#([a-z]+)"[\s\S]*?<span class="qtext">([^<]+)<\/span>/g)];
  assert.equal(cards.length, 5);
  assert.deepEqual(cards.map((m) => m[1]), ["dividend", "basic", "nhi", "etf", "gift"]);
  for (const m of cards) assert.match(m[2], /？$/);
  assert.match(html, /股利要合併還是分開報比較省？/);
  assert.match(html, /我會不會要繳最低稅負（基本稅額）？/);
});

test("保留試點版標示與免責文字，且 script 標籤正確閉合", () => {
  assert.match(html, /試點版・/);
  assert.match(html, /正式使用需公司資訊與法遵核准/);
  assert.match(html, /<script type="module" src="js\/app\.js"><\/script>/);
  assert.doesNotMatch(html, /<\\\/script>/);
});

test("每個工具都有載入範例按鈕，結果有收合的計算過程", () => {
  for (const tool of ["hh", "nhi", "etf", "gift", "estate"]) {
    assert.match(html, new RegExp('class="ghost small load-example" data-example="' + tool + '"'));
  }
  assert.match(app, /<details class="process"><summary>看計算過程與指南頁碼<\/summary>/);
  assert.match(app, /class="conclusion/);
  assert.match(app, /分開計稅比較省/);
});

test("原本的輸入欄位 id 都還在，計算呼叫不變", () => {
  for (const id of ["hh-net", "hh-div", "hh-os", "hh-ins", "nhi-base", "nhi-kind", "gf-total", "gf-years", "es-owned", "es-fictional", "es-residual"]) {
    assert.match(html, new RegExp('id="' + id + '"'));
  }
});
