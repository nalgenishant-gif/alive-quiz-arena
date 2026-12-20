
const PROJECT_ID = "alive-quiz-arena";
const ALLOWED_ORIGIN = "https://alive-quiz-arena.web.app";

let cachedKeys;
let keysExpiry = 0;

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");

    const headers = {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization"
    };

    const reply = (data, status = 200) =>
      new Response(JSON.stringify(data), { status, headers });

    if (origin && origin !== ALLOWED_ORIGIN) {
      return reply({ error: "Forbidden origin." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    if (request.method !== "POST") {
      return reply({ error: "POST method required." }, 405);
    }

    try {
      const auth = request.headers.get("Authorization") || "";
      const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
      const parts = token.split(".");

      if (parts.length !== 3) {
        return reply({ error: "Firebase login required." }, 401);
      }

      const decode = (value) =>
        JSON.parse(
          atob(value.replace(/-/g, "+").replace(/_/g, "/")
            .padEnd(Math.ceil(value.length / 4) * 4, "="))
        );

      const jwtHeader = decode(parts[0]);
      const payload = decode(parts[1]);

      if (
        payload.aud !== PROJECT_ID ||
        payload.iss !== `https://securetoken.google.com/${PROJECT_ID}` ||
        payload.sub !== env.ADMIN_UID ||
        payload.exp * 1000 < Date.now() ||
        jwtHeader.alg !== "RS256"
      ) {
        return reply({ error: "Admin access denied." }, 403);
      }

      if (!cachedKeys || Date.now() > keysExpiry) {
        const response = await fetch(
          "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
        );
        if (!response.ok) throw new Error("Could not verify Firebase login.");
        cachedKeys = (await response.json()).keys;
        keysExpiry = Date.now() + 3600000;
      }

      const jwk = cachedKeys.find(k => k.kid === jwtHeader.kid);
      if (!jwk) return reply({ error: "Invalid login key." }, 401);

      const publicKey = await crypto.subtle.importKey(
        "jwk", jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false, ["verify"]
      );

      const signature = Uint8Array.from(
        atob(parts[2].replace(/-/g, "+").replace(/_/g, "/")
          .padEnd(Math.ceil(parts[2].length / 4) * 4, "=")),
        c => c.charCodeAt(0)
      );

      const valid = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        publicKey,
        signature,
        new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
      );

      if (!valid) return reply({ error: "Invalid login token." }, 401);

      const body = await request.json();
      const { className, subject, chapter, count } = body;

      if (
        !["10", "11", "12"].includes(String(className)) ||
        typeof subject !== "string" ||
        typeof chapter !== "string" ||
        !subject.trim() || !chapter.trim() ||
        subject.length > 80 || chapter.length > 120 ||
        ![20, 50, 100].includes(Number(count))
      ) {
        return reply({ error: "Invalid question settings." }, 400);
      }

      const prompt = `
You are an expert Indian school examination question setter.

Generate exactly ${count} original multiple-choice questions.

Class: ${className}
Subject: ${subject}
Chapter: ${chapter}

Requirements:
- Follow the appropriate Indian school curriculum and class level.
- Generate diverse, accurate questions.
- Exactly four options per question.
- Exactly one correct answer.
- Give a clear explanation.
- Avoid duplicate questions.
- Return JSON only.

Format:
{
 "questions": [
  {
   "question": "Question text",
   "options": {
    "A": "Option A",
    "B": "Option B",
    "C": "Option C",
    "D": "Option D"
   },
   "correctAnswer": "A",
   "explanation": "Detailed explanation"
  }
 ]
}
`;

      const aiResponse = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.4
            }
          })
        }
      );

      const aiData = await aiResponse.json();

      if (!aiResponse.ok) {
        return reply({
          error: "Gemini request failed.",
          details: aiData.error?.message || "Try again."
        }, 502);
      }

      const output = aiData.candidates?.[0]?.content?.parts
        ?.map(p => p.text || "").join("");

      if (!output) return reply({ error: "Empty AI response." }, 502);

      const result = JSON.parse(output);

      if (
        !Array.isArray(result.questions) ||
        result.questions.length !== Number(count)
      ) {
        return reply({ error: "Unexpected question count from AI." }, 502);
      }

      return reply({
        success: true,
        className: String(className),
        subject,
        chapter,
        questions: result.questions
      });

    } catch (error) {
      return reply({
        error: "Request failed.",
        details: error.message
      }, 500);
    }
  }
};
