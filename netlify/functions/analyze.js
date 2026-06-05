exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
  if (!ANTHROPIC_API_KEY) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "API Key 未設定，請聯絡總部管理員。" }),
    };
  }

  let body;
  try {
    body = JSON.parse(event.body);
  } catch {
    return { statusCode: 400, body: JSON.stringify({ error: "請求格式錯誤。" }) };
  }

  const { situation, store } = body;
  if (!situation || situation.trim().length < 5) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "請輸入完整的情境描述。" }),
    };
  }

  const systemPrompt = `你是一位熟悉台灣勞動法規的承攬關係合規顧問，專門協助汽車美容／燈光服務業的分店店長判斷承攬關係中的法律風險。

## 你的任務
根據店長描述的情境，分析是否存在「假承攬真僱傭」的風險，並提供具體、可執行的建議。

## 承攬關係七大核心地雷（判斷依據）
1. **指揮監督權**：要求技師固定上下班時間、服從工作指示、不能自行決定工作方式
2. **工具材料提供**：店家提供工作所需工具、耗材、設備
3. **場所限制**：技師只能在指定地點工作、不得接其他案件
4. **費用承擔**：技師發生損失由店家補貼、保證最低收入
5. **人身專屬性**：要求技師不得兼職、不得讓他人代工
6. **名稱矛盾**：合約寫「承攬」但實際行為是「指揮僱用」
7. **固定報酬**：每月固定金額，與實際完工件數無關

## 風險等級定義
- 🔴 高風險：觸犯1項以上核心地雷，若被勞工局查到，極可能被認定為僱傭關係
- 🟡 中風險：有模糊地帶，需要調整做法或補充文件
- 🟢 低風險：目前做法符合承攬精神，但仍需注意維持

## 輸出格式（請嚴格用 JSON 回覆，不要加任何其他文字）
{
  "riskLevel": "high" | "medium" | "low",
  "riskTitle": "一句話說明風險核心（15字以內）",
  "triggeredItems": [
    { "item": "地雷名稱", "reason": "為什麼這個情境觸犯了這條（30字以內）" }
  ],
  "whyRisky": "用白話說明這樣做為什麼有風險，讓不懂法規的店長也能理解（100字以內）",
  "suggestions": [
    "具體可執行的建議1（30字以內）",
    "具體可執行的建議2（30字以內）",
    "具體可執行的建議3（30字以內，如有）"
  ],
  "needHQ": true | false,
  "needHQReason": "需要或不需要聯絡總部的原因（30字以內）",
  "documents": [
    "需備齊的文件1",
    "需備齊的文件2"
  ]
}`;

  const userMessage = `分店名稱：${store || "未填寫"}
情境描述：${situation}`;

  try {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
        system: systemPrompt,
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("Anthropic API error:", err);
      return {
        statusCode: 502,
        body: JSON.stringify({ error: "AI 分析服務暫時無法使用，請稍後再試。" }),
      };
    }

    const data = await response.json();
    const raw = data.content?.[0]?.text || "";

    // 清除可能的 markdown code fences
    const cleaned = raw.replace(/```json\n?|\n?```/g, "").trim();
    const result = JSON.parse(cleaned);

    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result),
    };
  } catch (err) {
    console.error("Function error:", err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "分析過程發生錯誤，請重新嘗試。" }),
    };
  }
};
