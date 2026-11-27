# 從零手刻 AI Agent：從 LLM API 到自動任務助理

這是一份「不依賴 LangChain 等現成框架、只用最基礎 Python 語法，從零手刻理解 LLM API 到 AI Agent 運作原理」的入門筆記。全書從最基本的單次 HTTP 請求出發，逐步加入對話記憶、JSON 輸出協定、本地函式呼叫與 `while` 自動迴圈，最終完成一個可讀寫本地檔案的自動任務助理。

每一章皆附有資料結構重點、精簡核心程式碼，以及完整的模擬終端機執行紀錄，方便直接觀察每一次請求送出與模型回傳的 JSON 資料流。

對話網址:https://share.gemini.google/tSd6mtroadOK

## 章節目錄

1. [第 1 章：發送第一個請求——用最基礎的程式語法呼叫 LLM API](#第-1-章發送第一個請求用最基礎的程式語法呼叫-llm-api)
2. [第 2 章：維持對話記憶——用陣列保存並重複傳送歷史訊息](#第-2-章維持對話記憶用陣列保存並重複傳送歷史訊息)
3. [第 3 章：固定回答格式——讓模型穩定輸出程式可解析的 JSON](#第-3-章固定回答格式讓模型穩定輸出程式可解析的-json)
4. [第 4 章：連接外部程式——從零手刻讓模型呼叫本地函式的機制](#第-4-章連接外部程式從零手刻讓模型呼叫本地函式的機制)
5. [第 5 章：建立自動執行迴圈——用 while 迴圈組合出完整的 AI Agent](#第-5-章建立自動執行迴圈用-while-迴圈組合出完整的-ai-agent)
6. [第 6 章：綜合實戰演練——手刻一個能讀寫本地檔案的自動任務助理](#第-6-章綜合實戰演練手刻一個能讀寫本地檔案的自動任務助理)

---

## 第 1 章：發送第一個請求——用最基礎的程式語法呼叫 LLM API

呼叫 LLM API 的本質，就是用程式發送一個 HTTP POST 請求給遠端伺服器，附上一份 JSON 格式的資料；伺服器運算完後，再回傳一份 JSON 格式的結果。這本書統一使用目前最通用的 OpenAI Chat Completions 資料格式（Gemini、DeepSeek、本地端 Ollama 也都相容這套格式）。

### 資料結構重點

- **Headers（請求標頭）**：放身分驗證與資料型態。
  - `Authorization`：填入你的 API 金鑰，格式固定為 `Bearer 你的金鑰`。
  - `Content-Type`：固定填 `application/json`，告知伺服器送過去的內容是 JSON。
- **Payload（送出的請求內容）**：
  - `model`：字串，指定要呼叫的模型名稱。
  - `messages`：陣列（List），裡面裝對話物件。每一個物件必須包含 `role`（發話角色，`user` 代表使用者）與 `content`（發話文字）。
- **Response（收到的回傳內容）**：
  - `choices`：陣列，模型生成的結果放在第 0 筆裡，實際文字路徑是 `choices[0]["message"]["content"]`。
  - `usage`：物件，紀錄本次輸入與輸出消耗的 token 數量。

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}
payload = {
    "model": "gpt-4o-mini",
    "messages": [{"role": "user", "content": "台灣最高的山是哪一座？用一句話回答。"}]
}

print("=== 送出的資料 ===\n" + json.dumps(payload, ensure_ascii=False, indent=2))
res = requests.post(url, headers=headers, json=payload).json()
print("=== 收到的 JSON ===\n" + json.dumps(res, ensure_ascii=False, indent=2))
print("=== 取出回答 ===\n" + res["choices"][0]["message"]["content"])
```

### 模擬終端機執行紀錄

```text
$ python ch1_basic.py
=== 送出的資料 ===
{
  "model": "gpt-4o-mini",
  "messages": [
    {
      "role": "user",
      "content": "台灣最高的山是哪一座？用一句話回答。"
    }
  ]
}
=== 收到的 JSON ===
{
  "id": "chatcmpl-9xK2mP1a",
  "object": "chat.completion",
  "created": 1732675200,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "台灣最高的山是玉山，主峰海拔為 3,952 公尺。"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 22,
    "completion_tokens": 16,
    "total_tokens": 38
  }
}
=== 取出回答 ===
台灣最高的山是玉山，主峰海拔為 3,952 公尺。
```

---

## 第 2 章：維持對話記憶——用陣列保存並重複傳送歷史訊息

LLM API 伺服器是「無狀態（Stateless）」的：每次請求結束後，伺服器不會記住你上一句問過什麼。要讓模型記得前文，必須由**我們自己的程式**維護一個 `messages` 陣列，把過去的問答全部存下來，並在下一次發送請求時**整份陣列重新送出**。

### 資料結構重點

- **三種常見的 `role`（角色標籤）**：
  - `system`：給模型的固定指示或輸出規範，通常放在陣列第 0 筆。
  - `user`：使用者輸入的訊息。
  - `assistant`：模型回傳的訊息。
- **維持記憶的固定流程**：
  1. 把使用者的新問題用 `append()` 加入 `messages`。
  2. 將整份 `messages` 送給 API。
  3. 拿到模型的回覆後，把 `{"role": "assistant", "content": 回覆}` 也用 `append()` 存回 `messages`。
- **Token 變化**：因為每次都會重送完整歷史陣列，所以回傳結果中的 `prompt_tokens` 會隨著對話輪數增加而變大。

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}
messages = [{"role": "system", "content": "你是簡短回答問題的助理。"}]

def chat(user_text):
    messages.append({"role": "user", "content": user_text})
    payload = {"model": "gpt-4o-mini", "messages": messages}
    print("=== 本次送出的資料 ===\n" + json.dumps(payload, ensure_ascii=False, indent=2))
    res = requests.post(url, headers=headers, json=payload).json()
    reply = res["choices"][0]["message"]["content"]
    messages.append({"role": "assistant", "content": reply})
    print("=== 本次收到的 JSON ===\n" + json.dumps(res, ensure_ascii=False, indent=2) + "\n")
    return reply

chat("我叫小明，我養了一隻叫麻糬的橘貓。")
chat("我的貓叫什麼名字？")
```

### 模擬終端機執行紀錄

```text
$ python ch2_memory.py
=== 本次送出的資料 ===
{
  "model": "gpt-4o-mini",
  "messages": [
    {
      "role": "system",
      "content": "你是簡短回答問題的助理。"
    },
    {
      "role": "user",
      "content": "我叫小明，我養了一隻叫麻糬的橘貓。"
    }
  ]
}
=== 本次收到的 JSON ===
{
  "id": "chatcmpl-9xK3bN7q",
  "object": "chat.completion",
  "created": 1732675210,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "你好小明，記住了，你的橘貓叫麻糬。"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 35,
    "completion_tokens": 14,
    "total_tokens": 49
  }
}

=== 本次送出的資料 ===
{
  "model": "gpt-4o-mini",
  "messages": [
    {
      "role": "system",
      "content": "你是簡短回答問題的助理。"
    },
    {
      "role": "user",
      "content": "我叫小明，我養了一隻叫麻糬的橘貓。"
    },
    {
      "role": "assistant",
      "content": "你好小明，記住了，你的橘貓叫麻糬。"
    },
    {
      "role": "user",
      "content": "我的貓叫什麼名字？"
    }
  ]
}
=== 本次收到的 JSON ===
{
  "id": "chatcmpl-9xK3cR9w",
  "object": "chat.completion",
  "created": 1732675215,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "你的貓叫麻糬。"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 62,
    "completion_tokens": 11,
    "total_tokens": 73
  }
}
```

觀察第二次請求：送出去的 `messages` 陣列裡已經包含第一輪的 `user` 與 `assistant` 紀錄，同時 `prompt_tokens` 也從 `35` 上升到 `62`。

---

## 第 3 章：固定回答格式——讓模型穩定輸出程式可解析的 JSON

後續要製作 AI Agent 時，程式必須根據模型的回答自動決定「要不要呼叫函式」或「要傳入什麼參數」。如果模型回傳自然語言（例如：「這是一顆鍵盤，價格 850 元，我覺得有點貴」），程式很難穩定擷取資料。因此必須強制模型輸出固定結構的 JSON。

### 資料結構重點

- **強制 JSON 的兩個條件（缺一不可）**：
  1. 在請求的 `payload` 中加入 `"response_format": {"type": "json_object"}`，強制伺服器只吐出合法的 JSON 語法（不會多印廢話或 Markdown 符號）。
  2. 在 `system` 訊息中明確寫出「JSON」這個字眼，並規定確切的欄位名稱與資料型別。
- **回傳資料的關鍵細節（字串 vs. 字典）**：
  - API 回傳的外層是 JSON，但 `choices[0]["message"]["content"]` 裡面的值**只是一段長得像 JSON 的純字串**（在終端機裡會看到反斜線 `\"` 跳脫符號）。
  - 程式必須執行 `json.loads()`，把這段字串解析成 Python 字典，才能直接用 `data["price"]` 讀取數值做邏輯判斷。

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}
payload = {
    "model": "gpt-4o-mini",
    "response_format": {"type": "json_object"},
    "messages": [
        {"role": "system", "content": "從句子擷取資訊，只回傳 JSON，欄位為：item(字串)、price(整數)、is_expensive(布林值，超過500為true)。"},
        {"role": "user", "content": "我今天花 850 元買了一顆機械鍵盤。"}
    ]
}

print("=== 送出的資料 ===\n" + json.dumps(payload, ensure_ascii=False, indent=2))
res = requests.post(url, headers=headers, json=payload).json()
print("=== 收到的完整 JSON ===\n" + json.dumps(res, ensure_ascii=False, indent=2))
data = json.loads(res["choices"][0]["message"]["content"])
print(f"=== 解析為字典後讀取 ===\n品項: {data['item']} | 價格: {data['price']} | 算貴嗎: {data['is_expensive']}")
```

### 模擬終端機執行紀錄

```text
$ python ch3_json.py
=== 送出的資料 ===
{
  "model": "gpt-4o-mini",
  "response_format": {
    "type": "json_object"
  },
  "messages": [
    {
      "role": "system",
      "content": "從句子擷取資訊，只回傳 JSON，欄位為：item(字串)、price(整數)、is_expensive(布林值，超過500為true)。"
    },
    {
      "role": "user",
      "content": "我今天花 850 元買了一顆機械鍵盤。"
    }
  ]
}
=== 收到的完整 JSON ===
{
  "id": "chatcmpl-9xK4dV2p",
  "object": "chat.completion",
  "created": 1732675240,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "{\"item\": \"機械鍵盤\", \"price\": 850, \"is_expensive\": true}"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 68,
    "completion_tokens": 24,
    "total_tokens": 92
  }
}
=== 解析為字典後讀取 ===
品項: 機械鍵盤 | 價格: 850 | 算貴嗎: True
```

觀察 `content` 欄位：原本是包在雙引號裡的字串 `"{\"item\": \"機械鍵盤\", ...}"`，經過最後兩行的 `json.loads()` 轉換後，就變成程式可以直接讀取和比對的標準資料（`850` 是整數、`True` 是布林值）。

---

## 第 4 章：連接外部程式——從零手刻讓模型呼叫本地函式的機制

LLM 本身無法連網查即時資料，也不能直接執行你電腦裡的程式碼。所謂「讓模型呼叫函式」，實際運作流程分成三步：

1. 在 `system` 訊息中列出本地有哪些函式、需要哪些參數，要求模型只輸出固定格式的 JSON 指令。
2. 程式收到 JSON 字串後，用 `json.loads()` 解析出「函式名稱」與「參數字典」。
3. 由**我們自己的 Python 程式**去呼叫對應的本地函式，取得真正的執行結果。

### 資料結構重點

- **`TOOLS`（本地函式對照表）**：一個 Python 字典，Key 是函式名稱（字串），Value 是對應的 Python 函式本體。例如 `{"get_weather": get_weather}`。
- **指令 JSON 協定**：約定模型只回傳兩個欄位：
  - `tool`：字串，要執行的函式名稱。
  - `args`：字典，要傳入該函式的參數名稱與數值。
- **動態呼叫語法**：`TOOLS[cmd["tool"]](**cmd["args"])`。
  - `TOOLS[cmd["tool"]]` 會從字典裡取出對應的函式。
  - `**cmd["args"]` 會把字典 `{"city": "台北"}` 拆開，等同於直接呼叫 `get_weather(city="台北")`。

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}

def get_weather(city):
    return {"台北": "16度，有陣雨", "高雄": "26度，晴天"}.get(city, "查無資料")

TOOLS = {"get_weather": get_weather}
payload = {
    "model": "gpt-4o-mini",
    "response_format": {"type": "json_object"},
    "messages": [
        {"role": "system", "content": '可用工具：get_weather(city)。請只回傳 JSON：{"tool": "函式名", "args": {"city": "城市"}}'},
        {"role": "user", "content": "台北現在天氣怎麼樣？"}
    ]
}

print("=== 送出的資料 ===\n" + json.dumps(payload, ensure_ascii=False, indent=2))
res = requests.post(url, headers=headers, json=payload).json()
print("=== 收到的完整 JSON ===\n" + json.dumps(res, ensure_ascii=False, indent=2))
cmd = json.loads(res["choices"][0]["message"]["content"])
result = TOOLS[cmd["tool"]](**cmd["args"])
print(f"=== 解析並執行本地函式 ===\n呼叫: {cmd['tool']}({cmd['args']})\n結果: {result}")
```

### 模擬終端機執行紀錄

```text
$ python ch4_tool.py
=== 送出的資料 ===
{
  "model": "gpt-4o-mini",
  "response_format": {
    "type": "json_object"
  },
  "messages": [
    {
      "role": "system",
      "content": "可用工具：get_weather(city)。請只回傳 JSON：{\"tool\": \"函式名\", \"args\": {\"city\": \"城市\"}}"
    },
    {
      "role": "user",
      "content": "台北現在天氣怎麼樣？"
    }
  ]
}
=== 收到的完整 JSON ===
{
  "id": "chatcmpl-9xK5eW8k",
  "object": "chat.completion",
  "created": 1732675300,
  "model": "gpt-4o-mini",
  "choices": [
    {
      "index": 0,
      "message": {
        "role": "assistant",
        "content": "{\"tool\": \"get_weather\", \"args\": {\"city\": \"台北\"}}"
      },
      "finish_reason": "stop"
    }
  ],
  "usage": {
    "prompt_tokens": 58,
    "completion_tokens": 18,
    "total_tokens": 76
  }
}
=== 解析並執行本地函式 ===
呼叫: get_weather({'city': '台北'})
結果: 16度，有陣雨
```

觀察最後兩行：模型完全沒有執行任何程式碼，它只負責從自然語言「台北現在天氣怎麼樣？」中抽出 `tool` 和 `args`；真正查出 `"16度，有陣雨"` 的是本地的 Python 函式。

---

## 第 5 章：建立自動執行迴圈——用 while 迴圈組合出完整的 AI Agent

第 4 章的程式執行完本地函式就結束了，模型並不知道函式跑出什麼結果，也無法整理出最終回答。把第 2 章的「歷史陣列」、第 3 章的「JSON 輸出」、第 4 章的「本地函式呼叫」放進同一個 `while` 迴圈裡，就構成了 AI Agent 的核心結構。

### 資料結構重點

- **雙模式 JSON 協定（模型每輪必須二選一）**：
  - **需要呼叫工具**：`{"action": "call_tool", "tool": "函式名", "args": {...}}`
  - **任務完成，結束迴圈**：`{"action": "finish", "answer": "給使用者的最終回覆"}`
- **每輪迴圈中 `messages` 的資料流**：
  1. 送出目前的 `messages` 陣列給 API。
  2. 把模型回傳的 JSON 字串，以 `role: "assistant"` 存入 `messages`。
  3. 判斷 `cmd["action"]`：
     - 若為 `"finish"`：印出 `cmd["answer"]` 並 `break` 跳出迴圈。
     - 若為 `"call_tool"`：執行本地函式取得 `result`，把 `"工具執行結果: " + result` 以 `role: "user"` 塞回 `messages`，進入下一輪迴圈。
- **迴圈上限防呆**：加上 `while step <= 5`，防止模型判斷失誤時不斷重複呼叫工具造成無窮迴圈。

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}

def get_weather(city):
    return {"台北": "16度，有陣雨", "高雄": "26度，晴天"}.get(city, "查無資料")

TOOLS = {"get_weather": get_weather}
system_prompt = (
    '可用工具：get_weather(city)。只回傳 JSON，格式二選一：'
    '1. {"action": "call_tool", "tool": "函式名", "args": {...}} '
    '2. {"action": "finish", "answer": "最終回答"}'
)
messages = [
    {"role": "system", "content": system_prompt},
    {"role": "user", "content": "查一下台北天氣，並建議要不要帶外套。"}
]

step = 1
while step <= 5:
    payload = {"model": "gpt-4o-mini", "response_format": {"type": "json_object"}, "messages": messages}
    print(f"\n========== 第 {step} 輪迴圈 ==========")
    print("[1. 本輪送出的 messages]\n" + json.dumps(messages, ensure_ascii=False, indent=2))
    res = requests.post(url, headers=headers, json=payload).json()
    raw = res["choices"][0]["message"]["content"]
    print("[2. 模型回傳指令]\n" + raw)
    cmd = json.loads(raw)
    messages.append({"role": "assistant", "content": raw})
    if cmd["action"] == "finish":
        print("[3. 迴圈結束，最終回答]\n" + cmd["answer"])
        break
    result = TOOLS[cmd["tool"]](**cmd["args"])
    print(f"[3. 本地函式執行結果]\n{cmd['tool']}({cmd['args']}) -> {result}")
    messages.append({"role": "user", "content": f"工具執行結果: {result}"})
    step += 1
```

### 模擬終端機執行紀錄

```text
$ python ch5_agent_loop.py

========== 第 1 輪迴圈 ==========
[1. 本輪送出的 messages]
[
  {
    "role": "system",
    "content": "可用工具：get_weather(city)。只回傳 JSON，格式二選一：1. {\"action\": \"call_tool\", \"tool\": \"函式名\", \"args\": {...}} 2. {\"action\": \"finish\", \"answer\": \"最終回答\"}"
  },
  {
    "role": "user",
    "content": "查一下台北天氣，並建議要不要帶外套。"
  }
]
[2. 模型回傳指令]
{"action": "call_tool", "tool": "get_weather", "args": {"city": "台北"}}
[3. 本地函式執行結果]
get_weather({'city': '台北'}) -> 16度，有陣雨

========== 第 2 輪迴圈 ==========
[1. 本輪送出的 messages]
[
  {
    "role": "system",
    "content": "可用工具：get_weather(city)。只回傳 JSON，格式二選一：1. {\"action\": \"call_tool\", \"tool\": \"函式名\", \"args\": {...}} 2. {\"action\": \"finish\", \"answer\": \"最終回答\"}"
  },
  {
    "role": "user",
    "content": "查一下台北天氣，並建議要不要帶外套。"
  },
  {
    "role": "assistant",
    "content": "{\"action\": \"call_tool\", \"tool\": \"get_weather\", \"args\": {\"city\": \"台北\"}}"
  },
  {
    "role": "user",
    "content": "工具執行結果: 16度，有陣雨"
  }
]
[2. 模型回傳指令]
{"action": "finish", "answer": "台北目前 16 度且有陣雨，建議帶件防風防水的外套出門。"}
[3. 迴圈結束，最終回答]
台北目前 16 度且有陣雨，建議帶件防風防水的外套出門。
```

對比兩輪的 `[1. 本輪送出的 messages]`：第 2 輪多出了第 1 輪模型的呼叫指令（`assistant`）與本地函式跑出來的結果（`user`）。模型讀到 `"工具執行結果: 16度，有陣雨"` 後，確認資訊足夠，於是輸出 `"action": "finish"` 終止迴圈。

---

## 第 6 章：綜合實戰演練——手刻一個能讀寫本地檔案的自動任務助理

要讓 AI Agent 具備不同能力，**完全不需要改動第 5 章的 `while` 迴圈結構**。只要替換 `TOOLS` 字典裡的本地函式，並在 `system_prompt` 更新工具清單，Agent 就能自動串接多個步驟完成任務。

本章實作兩個檔案工具，讓 Agent 在沒有人工介入的情況下，連續完成「讀檔 → 整理內容 → 寫檔 → 回報結束」三輪自動執行。

### 資料結構重點

- **新增的兩個本地函式**：
  - `read_file(path)`：開啟指定路徑文字檔，回傳檔案內的純文字字串。
  - `write_file(path, content)`：將字串寫入指定路徑，並回傳確認訊息（例如 `"已成功寫入 todo.md"`），讓下一輪的模型知道寫入動作已完成。
- **三輪執行流程**：
  - 第 1 輪：模型不知道檔案內容，發出 `read_file` 指令。
  - 第 2 輪：模型讀到塞回 `messages` 的檔案內容，整理成 Markdown 格式後，發出 `write_file` 指令。
  - 第 3 輪：模型讀到 `"工具執行結果: 已成功寫入 todo.md"`，確認任務完成，發出 `finish` 指令並跳出迴圈。

### 事前準備的本地檔案（`notes.txt`）

```text
週一開會：確認API規格
週三報告：繳交期中草稿
```

### 核心程式碼（Python）

```python
import json, requests

url = "[https://api.openai.com/v1/chat/completions](https://api.openai.com/v1/chat/completions)"
headers = {"Authorization": "Bearer YOUR_API_KEY", "Content-Type": "application/json"}

def read_file(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()

def write_file(path, content):
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    return f"已成功寫入 {path}"

TOOLS = {"read_file": read_file, "write_file": write_file}
system_prompt = (
    '可用工具：read_file(path)、write_file(path, content)。只回傳 JSON，格式二選一：'
    '1. {"action": "call_tool", "tool": "函式名", "args": {...}} '
    '2. {"action": "finish", "answer": "最終回答"}'
)
messages = [
    {"role": "system", "content": system_prompt},
    {"role": "user", "content": "讀取 notes.txt，整理成 Markdown 核取方塊清單並寫入 todo.md。"}
]

step = 1
while step <= 5:
    payload = {"model": "gpt-4o-mini", "response_format": {"type": "json_object"}, "messages": messages}
    print(f"\n========== 第 {step} 輪迴圈 ==========")
    print("[1. 本輪送出的 messages]\n" + json.dumps(messages, ensure_ascii=False, indent=2))
    res = requests.post(url, headers=headers, json=payload).json()
    raw = res["choices"][0]["message"]["content"]
    print("[2. 模型回傳指令]\n" + raw)
    cmd = json.loads(raw)
    messages.append({"role": "assistant", "content": raw})
    if cmd["action"] == "finish":
        print("[3. 迴圈結束，最終回答]\n" + cmd["answer"])
        break
    result = TOOLS[cmd["tool"]](**cmd["args"])
    print(f"[3. 本地函式執行結果]\n{cmd['tool']}({cmd['args']}) -> {result}")
    messages.append({"role": "user", "content": f"工具執行結果: {result}"})
    step += 1
```

### 模擬終端機執行紀錄

```text
$ python ch6_file_agent.py

========== 第 1 輪迴圈 ==========
[1. 本輪送出的 messages]
[
  {
    "role": "system",
    "content": "可用工具：read_file(path)、write_file(path, content)。只回傳 JSON，格式二選一：1. {\"action\": \"call_tool\", \"tool\": \"函式名\", \"args\": {...}} 2. {\"action\": \"finish\", \"answer\": \"最終回答\"}"
  },
  {
    "role": "user",
    "content": "讀取 notes.txt，整理成 Markdown 核取方塊清單並寫入 todo.md。"
  }
]
[2. 模型回傳指令]
{"action": "call_tool", "tool": "read_file", "args": {"path": "notes.txt"}}
[3. 本地函式執行結果]
read_file({'path': 'notes.txt'}) -> 週一開會：確認API規格
週三報告：繳交期中草稿

========== 第 2 輪迴圈 ==========
[1. 本輪送出的 messages]
[
  {
    "role": "system",
    "content": "可用工具：read_file(path)、write_file(path, content)。只回傳 JSON，格式二選一：1. {\"action\": \"call_tool\", \"tool\": \"函式名\", \"args\": {...}} 2. {\"action\": \"finish\", \"answer\": \"最終回答\"}"
  },
  {
    "role": "user",
    "content": "讀取 notes.txt，整理成 Markdown 核取方塊清單並寫入 todo.md。"
  },
  {
    "role": "assistant",
    "content": "{\"action\": \"call_tool\", \"tool\": \"read_file\", \"args\": {\"path\": \"notes.txt\"}}"
  },
  {
    "role": "user",
    "content": "工具執行結果: 週一開會：確認API規格\n週三報告：繳交期中草稿"
  }
]
[2. 模型回傳指令]
{"action": "call_tool", "tool": "write_file", "args": {"path": "todo.md", "content": "- [ ] 週一開會：確認API規格\n- [ ] 週三報告：繳交期中草稿"}}
[3. 本地函式執行結果]
write_file({'path': 'todo.md', 'content': '- [ ] 週一開會：確認API規格\n- [ ] 週三報告：繳交期中草稿'}) -> 已成功寫入 todo.md

========== 第 3 輪迴圈 ==========
[1. 本輪送出的 messages]
[
  {
    "role": "system",
    "content": "可用工具：read_file(path)、write_file(path, content)。只回傳 JSON，格式二選一：1. {\"action\": \"call_tool\", \"tool\": \"函式名\", \"args\": {...}} 2. {\"action\": \"finish\", \"answer\": \"最終回答\"}"
  },
  {
    "role": "user",
    "content": "讀取 notes.txt，整理成 Markdown 核取方塊清單並寫入 todo.md。"
  },
  {
    "role": "assistant",
    "content": "{\"action\": \"call_tool\", \"tool\": \"read_file\", \"args\": {\"path\": \"notes.txt\"}}"
  },
  {
    "role": "user",
    "content": "工具執行結果: 週一開會：確認API規格\n週三報告：繳交期中草稿"
  },
  {
    "role": "assistant",
    "content": "{\"action\": \"call_tool\", \"tool\": \"write_file\", \"args\": {\"path\": \"todo.md\", \"content\": \"- [ ] 週一開會：確認API規格\\n- [ ] 週三報告：繳交期中草稿\"}}"
  },
  {
    "role": "user",
    "content": "工具執行結果: 已成功寫入 todo.md"
  }
]
[2. 模型回傳指令]
{"action": "finish", "answer": "已讀取 notes.txt，並將整理後的 Markdown 核取方塊清單寫入 todo.md。"}
[3. 迴圈結束，最終回答]
已讀取 notes.txt，並將整理後的 Markdown 核取方塊清單寫入 todo.md。
```

### 執行完成後的本地檔案（`todo.md`）

```markdown
- [ ] 週一開會：確認API規格
- [ ] 週三報告：繳交期中草稿
```

---

從第 1 章的單次 HTTP POST，到第 6 章能自動串接讀寫檔案的助理，底層始終只有四個元件：**HTTP 請求、不斷增長的 `messages` 陣列、JSON 指令協定、以及把執行結果塞回陣列的 `while` 迴圈**。主流 Agent 框架（如 LangChain、OpenAI Agents SDK）在底層做的也是同一件事，只是把 `TOOLS` 註冊、錯誤重試與 JSON 格式驗證包成現成的函式庫。