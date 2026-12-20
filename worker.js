
const PROJECT_ID = "alive-quiz-arena";
const ALLOWED_ORIGIN = "https://alive-quiz-arena.web.app";

let cachedKeys;
let keysExpiry = 0;

let serviceTokenCache = { token: null, expiry: 0 };
const b64url = bytes => {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = ""; for (const b of arr) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
};
const enc = s => new TextEncoder().encode(s);
async function googleAccessToken(env) {
  if (serviceTokenCache.token && Date.now() < serviceTokenCache.expiry - 60000) return serviceTokenCache.token;
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY || !env.FIREBASE_PROJECT_ID) throw new Error("Firebase service credentials are not configured.");
  const now = Math.floor(Date.now()/1000);
  const pem = env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,"\n");
  const der = Uint8Array.from(atob(pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"")), c=>c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, {name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"}, false, ["sign"]);
  const head = b64url(enc(JSON.stringify({alg:"RS256",typ:"JWT"})));
  const claim = b64url(enc(JSON.stringify({iss:env.FIREBASE_CLIENT_EMAIL,scope:"https://www.googleapis.com/auth/datastore",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600})));
  const input = `${head}.${claim}`;
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,enc(input));
  const assertion = `${input}.${b64url(sig)}`;
  const form = new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion});
  const response = await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:form});
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Could not obtain Firebase service access token.");
  serviceTokenCache={token:data.access_token,expiry:Date.now()+Number(data.expires_in||3600)*1000};
  return data.access_token;
}
async function firestoreRequest(env,path,method="GET",body) {
  const token=await googleAccessToken(env);
  const response=await fetch(`https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/${path}`,{
    method,headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined
  });
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error?.message||"Firestore request failed.");
  return data;
}
function fsString(v){return {stringValue:String(v??"")};}
function fsInt(v){return {integerValue:String(v)};}
function fsFields(obj){
  const fields={};
  for(const [k,v] of Object.entries(obj)){
    if(typeof v==="number") fields[k]=Number.isInteger(v)?fsInt(v):{doubleValue:v};
    else if(typeof v==="boolean") fields[k]={booleanValue:v};
    else if(v===null) fields[k]={nullValue:null};
    else if(Array.isArray(v)) fields[k]={arrayValue:{values:v.map(x=>typeof x==="number"?fsInt(x):fsString(x))}};
    else fields[k]=fsString(v);
  }
  return {fields};
}
function unpackFields(fields={}) {
  const out={};
  for(const [k,v] of Object.entries(fields)){
    if("stringValue" in v) out[k]=v.stringValue;
    else if("integerValue" in v) out[k]=Number(v.integerValue);
    else if("doubleValue" in v) out[k]=v.doubleValue;
    else if("booleanValue" in v) out[k]=v.booleanValue;
    else if("arrayValue" in v) out[k]=(v.arrayValue.values||[]).map(x=>x.stringValue??Number(x.integerValue));
  }
  return out;
}
async function requireStudent(env,uid){
  const d=await firestoreRequest(env,`students/${uid}`);
  const s=unpackFields(d.fields);
  if(!s.active || !["10","11","12"].includes(String(s.class))) throw new Error("Active student profile not found.");
  return s;
}
async function listAttempts(env){
  const all=[];
  let pageToken="";
  do {
    const suffix=pageToken?`&pageToken=${encodeURIComponent(pageToken)}`:"";
    const d=await firestoreRequest(env,`testAttempts?pageSize=1000${suffix}`);
    all.push(...(d.documents||[]).map(x=>({id:x.name.split("/").pop(),...unpackFields(x.fields)})));
    pageToken=d.nextPageToken||"";
  } while(pageToken);
  return all;
}
async function handlePerformanceAction(body,uid,env,reply){
  const action=body.action;
  if(action==="submit-result"){
    const {questionSetId,answers,reason,attemptId}=body;
    if(typeof questionSetId!=="string"||!Array.isArray(answers)||answers.length<1||answers.length>100||
       typeof attemptId!=="string"||!/^[a-f0-9-]{36}$/i.test(attemptId)) return reply({error:"Invalid test submission."},400);
    const student=await requireStudent(env,uid);
    const setDoc=await firestoreRequest(env,`questionBank/${encodeURIComponent(questionSetId)}`);
    const set=unpackFields(setDoc.fields);
    if(set.status!=="published"||String(set.className)!==String(student.class)) return reply({error:"This test is not available for your class."},403);
    const questions=setDoc.fields?.questions?.arrayValue?.values?.map(x=>unpackFields(x.mapValue?.fields))||[];
    if(!questions.length || questions.length!==answers.length) return reply({error:"Answer count does not match the published test."},400);
    let correct=0,attempted=0;
    const clean=answers.map((a,i)=>{
      const choice=a===null?null:String(a).toUpperCase();
      if(choice!==null&&!["A","B","C","D"].includes(choice)) throw new Error("Invalid answer choice.");
      if(choice!==null) attempted++;
      if(choice===String(questions[i].correctAnswer||"").toUpperCase()) correct++;
      return choice;
    });
    const total=questions.length,wrong=attempted-correct,skipped=total-attempted,percent=Math.round(correct/total*100);
    const session="2026-27";
    const id=`${uid}_${attemptId}`;
    const record={uid,studentId:student.studentId,fullName:student.fullName,className:String(student.class),questionSetId,subject:set.subject,chapter:set.chapter,session,correct,wrong,skipped,total,percent,reason:reason==="focus-lost"?"focus-lost":"completed",completedAt:new Date().toISOString()};
    await firestoreRequest(env,`testAttempts/${id}`,"PATCH",fsFields(record));
    return reply({success:true,result:{...record,attemptId:id}});
  }
  if(action==="my-performance"){
    const student=await requireStudent(env,uid);
    const all=await listAttempts(env);
    const mine=all.filter(a=>a.uid===uid).sort((a,b)=>String(b.completedAt).localeCompare(String(a.completedAt)));
    const totalQ=mine.reduce((n,a)=>n+(a.total||0),0),totalC=mine.reduce((n,a)=>n+(a.correct||0),0);
    const chapters={};
    for(const a of mine){const k=`${a.subject} • ${a.chapter}`;const x=chapters[k]||{chapter:k,correct:0,total:0,tests:0};x.correct+=a.correct||0;x.total+=a.total||0;x.tests++;chapters[k]=x;}
    return reply({success:true,student,attempts:mine,averagePercent:totalQ?Math.round(totalC/totalQ*100):0,chapters:Object.values(chapters).map(x=>({...x,percent:x.total?Math.round(x.correct/x.total*100):0}))});
  }
  if(action==="leaderboard"){
    await requireStudent(env,uid);
    const all=await listAttempts(env),session="2026-27",map={};
    for(const a of all.filter(x=>x.session===session)){
      const x=map[a.uid]||{uid:a.uid,fullName:a.fullName,className:a.className,correct:0,total:0,tests:0};
      x.correct+=a.correct||0;x.total+=a.total||0;x.tests++;map[a.uid]=x;
    }
    const rows=Object.values(map).filter(x=>x.tests>=3).map(x=>({...x,percent:x.total?Math.round(x.correct/x.total*100):0})).sort((a,b)=>b.percent-a.percent||b.correct-a.correct||b.tests-a.tests);
    return reply({success:true,session,leaderboard:rows});
  }
  if(action==="admin-performance"){
    if(uid!==env.ADMIN_UID)return reply({error:"Admin access required."},403);
    const all=await listAttempts(env);
    return reply({success:true,session:"2026-27",attempts:all});
  }
  return null;
}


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
        payload.exp * 1000 < Date.now() ||
        !Number.isFinite(Number(payload.iat)) ||
        Number(payload.iat) * 1000 > Date.now() + 5 * 60 * 1000 ||
        !payload.sub ||
        typeof payload.sub !== "string" ||
        jwtHeader.alg !== "RS256" ||
        !jwtHeader.kid
      ) {
        return reply({ error: "Invalid or expired Firebase login." }, 403);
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
      if (body.action) {
        const performanceResponse = await handlePerformanceAction(body, payload.sub, env, reply);
        if (performanceResponse) return performanceResponse;
      }
      if (payload.sub !== env.ADMIN_UID) return reply({ error: "Admin access required." }, 403);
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
