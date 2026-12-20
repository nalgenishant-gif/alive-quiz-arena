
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
You are an expert Indian school Accountancy question paper setter, CBSE curriculum specialist and examiner.

Generate exactly ${count} high-quality, original MCQs.

CLASS: ${className}
SUBJECT: ${subject}
CHAPTER: ${chapter}

ACADEMIC STANDARD:
- Follow the applicable Indian school curriculum and class level.
- Stay strictly within the specified chapter and syllabus.
- Use correct accounting terminology, accepted accounting treatments and accurate calculations.
- Questions must be suitable for serious school examination preparation.

QUESTION VARIETY:
Create a balanced mixture of:
1. Conceptual understanding questions.
2. Practical numerical questions.
3. Journal entry and accounting treatment questions.
4. Case-based and application-based questions.
5. Assertion and reasoning questions.
6. Higher-order thinking and tricky adjustment questions.

For a 20-question set, aim approximately for:
- 4 conceptual questions.
- 5 numerical/application questions.
- 4 journal-entry questions.
- 3 case-based questions.
- 2 assertion/reasoning questions.
- 2 challenging examination-style questions.

Scale this variety proportionately for larger sets.

QUALITY REQUIREMENTS:
- Every question must test a distinct concept, adjustment or application.
- Do not repeat the same concept with merely changed names or numbers.
- Include realistic numerical data wherever appropriate.
- Numerical questions must have internally consistent data.
- Exactly four meaningful options labelled A, B, C and D.
- Exactly one unambiguously correct answer.
- Distractors should be plausible and reflect common student mistakes.
- Avoid obviously silly or unrelated options.
- Provide a detailed explanation showing the accounting logic.
- For numerical questions, show the calculation or working.
- For journal-entry questions, explain the debit and credit treatment.
- Do not create ambiguous, incomplete or factually unsupported questions.
- Never invent accounting rules or statutory provisions.
- Verify every answer independently before returning it.
- Do not use duplicate or near-duplicate questions.

ASSERTION AND REASONING:
Where this format is used, clearly state both Assertion and Reason and include appropriate answer choices.

OUTPUT RULES:
- Return valid JSON only.
- Do not include Markdown fences or introductory text.
- Generate exactly ${count} questions.
- Do not omit any question.

REQUIRED JSON FORMAT:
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
      "explanation": "Detailed explanation with working wherever required."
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
  !result ||
  !Array.isArray(result.questions) ||
  result.questions.length !== Number(count)
) {
  return reply({ error: "Unexpected question count from AI." }, 502);
}

// Validate every generated question
const seenQuestions = new Set();

for (let i = 0; i < result.questions.length; i++) {
  const q = result.questions[i];

  if (
    !q ||
    typeof q.question !== "string" ||
    !q.question.trim() ||
    !q.options ||
    typeof q.options !== "object" ||
    !["A", "B", "C", "D"].every(
      key =>
        typeof q.options[key] === "string" &&
        q.options[key].trim().length > 0
    ) ||
    !["A", "B", "C", "D"].includes(q.correctAnswer) ||
    typeof q.explanation !== "string" ||
    !q.explanation.trim()
  ) {
    return reply({
      error: `Question ${i + 1} failed quality validation.`
    }, 502);
  }

  // Reject repeated options
  const optionValues = Object.values(q.options)
    .map(value => value.trim().toLowerCase());

  if (new Set(optionValues).size !== 4) {
    return reply({
      error: `Question ${i + 1} has duplicate options.`
    }, 502);
  }

  // Reject duplicate questions
  const normalizedQuestion = q.question
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  if (seenQuestions.has(normalizedQuestion)) {
    return reply({
      error: `Duplicate question detected at Q${i + 1}.`
    }, 502);
  }

  seenQuestions.add(normalizedQuestion);
}

// SECOND-STAGE AI ANSWER VERIFICATION

const verificationPrompt = `
You are an independent senior CBSE Accountancy examiner.

Independently solve and verify every question below.
Do NOT trust the supplied correctAnswer or explanation.

Check:
1. Whether the question is factually and academically correct.
2. Whether exactly one option is correct.
3. Whether the supplied correctAnswer matches your independent solution.
4. Whether numerical calculations and ratios are correct.
5. Whether the explanation supports the correct answer.
6. Whether the question belongs to the specified chapter and class.

If uncertain, mark FLAG.

Class: ${className}
Subject: ${subject}
Chapter: ${chapter}

QUESTIONS:
${JSON.stringify(result.questions)}

Return valid JSON only in this exact format:
{
  "reviews": [
    {
      "questionNumber": 1,
      "verdict": "PASS",
      "reason": "Brief verification reason"
    }
  ]
}

Return exactly ${count} reviews.
Use only PASS or FLAG as verdict.
`;

const verificationResponse = await fetch(
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
  {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: verificationPrompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.1
      }
    })
  }
);

if (!verificationResponse.ok) {
  return reply({
    error: "Answer verification service failed. Please try again."
  }, 502);
}

const verificationData = await verificationResponse.json();

const verificationOutput =
  verificationData.candidates?.[0]?.content?.parts
    ?.map(p => p.text || "").join("");

if (!verificationOutput) {
  return reply({
    error: "Empty answer verification response."
  }, 502);
}

let verificationResult;

try {
  verificationResult = JSON.parse(verificationOutput);
} catch {
  return reply({
    error: "Could not read verification results. Please try again."
  }, 502);
}

if (
  !Array.isArray(verificationResult.reviews) ||
  verificationResult.reviews.length !== Number(count)
) {
  return reply({
    error: "Incomplete answer verification. No questions were approved."
  }, 502);
}

const flaggedQuestions = [];

for (let i = 0; i < verificationResult.reviews.length; i++) {
  const review = verificationResult.reviews[i];

  if (
    review.questionNumber !== i + 1 ||
    !["PASS", "FLAG"].includes(review.verdict) ||
    typeof review.reason !== "string"
  ) {
    return reply({
      error: "Invalid verification result. Please generate again."
    }, 502);
  }

  if (review.verdict === "FLAG") {
    flaggedQuestions.push({
      questionNumber: review.questionNumber,
      reason: review.reason
    });
  }
}

if (flaggedQuestions.length > 0) {
  return reply({
    success: false,
    error: "Some questions failed independent answer verification.",
    flaggedQuestions
  }, 422);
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
