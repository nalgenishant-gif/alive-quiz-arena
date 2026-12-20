const firebaseConfig={apiKey:"AIzaSyDxfyavrnlJn64C9Aw5-rKQJD0gSrMucgc",authDomain:"alive-quiz-arena.firebaseapp.com",projectId:"alive-quiz-arena",storageBucket:"alive-quiz-arena.firebasestorage.app",messagingSenderId:"184397607793",appId:"1:184397607793:web:f74f94760fb71c890f7cd0",measurementId:"G-YMQW94W4P9"};
import{initializeApp}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import{getFirestore,doc,getDoc,setDoc,collection,addDoc,getDocs,query,orderBy,serverTimestamp}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),$=s=>document.querySelector(s);
const ADMIN_UID="jOe1eAWwjQfVgTHLBgT3GtMOd202";
// Replace this with the exact workers.dev URL shown on your Cloudflare Worker Overview page.
const WORKER_URL="https://alive-quiz-ai.nalgenishant.workers.dev";
let mode="login",generatedSet=null;
function setMode(next){mode=next;const r=mode==="register";$("#formTitle").textContent=r?"Create your account.":"Welcome back.";$("#formSubtitle").textContent=r?"Register yourself to join Alive Quiz Arena.":"Sign in with your Student ID.";$("#nameField").classList.toggle("hidden",!r);$("#classField").classList.toggle("hidden",!r);$("#confirmField").classList.toggle("hidden",!r);$("#fullName").required=r;$("#studentClass").required=r;$("#confirmPassword").required=r;$("#loginTab").classList.toggle("active",!r);$("#registerTab").classList.toggle("active",r);$("#submitBtn").textContent=r?"Create account →":"Login →";$("#helpText").textContent=r?"Use a unique Student ID. Keep your password private.":"Forgot your password? Contact your teacher.";}
$("#loginTab").addEventListener("click",()=>setMode("login"));$("#registerTab").addEventListener("click",()=>setMode("register"));
const studentEmail=id=>`${id.toLowerCase()}@students.alivequizarena.com`;
function showOnly(id){["#authView","#studentView","#adminView"].forEach(x=>$(x).classList.add("hidden"));$(id).classList.remove("hidden");}
onAuthStateChanged(auth,async user=>{if(!user){showOnly("#authView");return;}if(user.uid===ADMIN_UID){showOnly("#adminView");$("#adminMeta").textContent=`Administrator • ${user.uid}`;await loadQuestionBank();return;}try{const snap=await getDoc(doc(db,"students",user.uid));if(!snap.exists()){await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Student profile not found. Please register again or contact support.";return;}const s=snap.data();$("#studentWelcome").textContent=`Hello, ${s.firstName||"Student"}`;$("#studentMeta").textContent=`Student ID: ${s.studentId||"—"} • Class ${s.class}`;showOnly("#studentView");}catch(e){console.error(e);await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Could not load your profile. Please try again.";}});

$("#authForm").addEventListener("submit",async e=>{e.preventDefault();const id=$("#studentId").value.trim().toUpperCase(),password=$("#password").value;if(!/^[A-Z0-9_-]{4,24}$/.test(id)){ $("#authMessage").textContent="Student ID must be 4–24 characters: letters, numbers, _ or -.";return;}$("#submitBtn").disabled=true;$("#authMessage").textContent=mode==="register"?"Creating account…":"Signing in…";try{if(mode==="register"){const name=$("#fullName").value.trim(),cls=$("#studentClass").value;if(name.length<2)throw new Error("Enter your full name.");if(password!==$("#confirmPassword").value)throw new Error("Passwords do not match.");const c=await createUserWithEmailAndPassword(auth,studentEmail(id),password);await setDoc(doc(db,"students",c.user.uid),{studentId:id,firstName:name.split(/\s+/)[0],fullName:name,class:cls,active:true,createdAt:serverTimestamp()});}else await signInWithEmailAndPassword(auth,studentEmail(id),password);}catch(error){const code=error.code||"";$("#authMessage").textContent=code==="auth/email-already-in-use"?"This Student ID is already registered. Please log in instead.":code==="auth/invalid-credential"?"Incorrect Student ID or password.":error.message||"Could not complete registration.";}finally{$("#submitBtn").disabled=false;}});
async function loadQuestionBank(){const root=$("#questionBankList");root.textContent="Loading…";try{const snap=await getDocs(query(collection(db,"questionBank"),orderBy("createdAt","desc")));root.innerHTML="";if(snap.empty){root.textContent="No saved question sets yet.";return;}snap.forEach(d=>{const v=d.data(),item=document.createElement("div");item.className="bank-item";const b=document.createElement("b"),small=document.createElement("small");b.textContent=`Class ${v.className} • ${v.subject}`;small.textContent=`${v.chapter} • ${v.questions?.length||0} questions • Draft`;item.append(b,small);root.append(item);});}catch(e){root.textContent="Could not load bank. Check Firestore rules.";}}
$("#refreshBank").addEventListener("click",loadQuestionBank);
$("#generatorForm").addEventListener("submit",async e=>{e.preventDefault();const user=auth.currentUser;if(!user)return;const className=$("#className").value,subject=$("#subject").value.trim(),chapter=$("#chapter").value.trim(),count=Number($("#count").value);if(WORKER_URL.startsWith("REPLACE_")){$("#generatorMessage").textContent="First add your exact Cloudflare Worker URL in app.js.";return;}$("#generateBtn").disabled=true;$("#generatorMessage").textContent="Gemini is preparing your questions…";try{const token=await user.getIdToken(true),res=await fetch(WORKER_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},body:JSON.stringify({className,subject,chapter,count})}),data=await res.json();if(!res.ok)throw new Error(data.details||data.error||"Generation failed.");if(!Array.isArray(data.questions)||data.questions.length!==count)throw new Error("Unexpected question count.");generatedSet={className,subject,chapter,questions:data.questions};$("#generatedMeta").textContent=`Class ${className} • ${subject} • ${chapter} • ${count} questions`;renderPreview(data.questions);$("#generatedPanel").classList.remove("hidden");$("#generatorMessage").textContent="Generated. Review before saving.";}catch(err){$("#generatorMessage").textContent=err.message||"Generation failed.";}finally{$("#generateBtn").disabled=false;}});
function renderPreview(qs){const root=$("#questionPreview");root.innerHTML="";qs.forEach((q,i)=>{const a=document.createElement("article");a.className="question";const b=document.createElement("b");b.textContent=`Q${i+1}. ${q.question||""}`;const ol=document.createElement("ol");["A","B","C","D"].forEach(k=>{const li=document.createElement("li");li.textContent=`${k}. ${q.options?.[k]||""}`;ol.append(li);});const p=document.createElement("p");p.className="answer";p.textContent=`Correct: ${q.correctAnswer||"?"} — ${q.explanation||""}`;a.append(b,ol,p);root.append(a);});}
$("#saveQuestions").addEventListener("click",async()=>{if(!generatedSet)return;const btn=$("#saveQuestions");btn.disabled=true;try{await addDoc(collection(db,"questionBank"),{...generatedSet,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),status:"draft"});$("#generatorMessage").textContent="Saved to Question Bank as draft.";$("#generatedPanel").classList.add("hidden");generatedSet=null;await loadQuestionBank();}catch(e){$("#generatorMessage").textContent="Save failed. Publish the updated Firestore rules first.";}finally{btn.disabled=false;}});

// MANUAL BULK QUESTION IMPORT — separate from the existing Gemini generator.
let bulkSet = null;
function validateBulkSet(data) {
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("JSON must be an object.");
  const className=String(data.className||""), subject=String(data.subject||"").trim(), chapter=String(data.chapter||"").trim(), questions=data.questions;
  if (!["10","11","12"].includes(className)) throw new Error("className must be 10, 11 or 12.");
  if (!subject||subject.length>80) throw new Error("Enter a valid subject (maximum 80 characters).");
  if (!chapter||chapter.length>120) throw new Error("Enter a valid chapter (maximum 120 characters).");
  if (!Array.isArray(questions)||questions.length<1||questions.length>500) throw new Error("Questions must contain 1 to 500 MCQs.");
  const seen=new Set();
  questions.forEach((q,i)=>{
    const n=i+1;
    if(!q||typeof q.question!=="string"||!q.question.trim()) throw new Error(`Q${n}: question text is missing.`);
    if(!q.options||!["A","B","C","D"].every(k=>typeof q.options[k]==="string"&&q.options[k].trim())) throw new Error(`Q${n}: all four options are required.`);
    if(new Set(["A","B","C","D"].map(k=>q.options[k].trim().toLowerCase())).size!==4) throw new Error(`Q${n}: options must be different.`);
    if(!["A","B","C","D"].includes(q.correctAnswer)) throw new Error(`Q${n}: correctAnswer must be A, B, C or D.`);
    if(typeof q.explanation!=="string"||!q.explanation.trim()) throw new Error(`Q${n}: explanation is missing.`);
    const key=q.question.trim().toLowerCase().replace(/\s+/g," ");
    if(seen.has(key)) throw new Error(`Q${n}: duplicate question in this file.`);
    seen.add(key);
  });
  return {className,subject,chapter,questions};
}
function renderBulkPreview(questions){
  const root=$("#bulkQuestionPreview");root.innerHTML="";
  questions.forEach((q,i)=>{
    const article=document.createElement("article");article.className="question";
    const title=document.createElement("b");title.textContent=`Q${i+1}. ${q.question}`;
    const list=document.createElement("ol");
    ["A","B","C","D"].forEach(k=>{const item=document.createElement("li");item.textContent=`${k}. ${q.options[k]}`;list.append(item);});
    const answer=document.createElement("p");answer.className="answer";answer.textContent=`Correct: ${q.correctAnswer} — ${q.explanation}`;
    article.append(title,list,answer);root.append(article);
  });
}
$("#bulkFile")?.addEventListener("change",async event=>{
  const file=event.target.files?.[0];bulkSet=null;$("#bulkPreview").classList.add("hidden");$("#bulkMessage").textContent="";
  if(!file)return;
  if(file.size>2*1024*1024){$("#bulkMessage").textContent="File too large. Maximum size is 2 MB.";event.target.value="";return;}
  try{bulkSet=validateBulkSet(JSON.parse(await file.text()));$("#bulkMeta").textContent=`Class ${bulkSet.className} • ${bulkSet.subject} • ${bulkSet.chapter} • ${bulkSet.questions.length} questions`;renderBulkPreview(bulkSet.questions);$("#bulkPreview").classList.remove("hidden");$("#bulkMessage").textContent="Structure checked. Please review every answer before saving.";}
  catch(error){$("#bulkMessage").textContent=error.message||"Could not read JSON file.";}
});
$("#saveBulkQuestions")?.addEventListener("click",async()=>{
  const user=auth.currentUser;
  if(!user||user.uid!==ADMIN_UID||!bulkSet){$("#bulkMessage").textContent="Admin login required. Select a valid JSON file again.";return;}
  const btn=$("#saveBulkQuestions");btn.disabled=true;
  try{
    const existing=await getDocs(collection(db,"questionBank"));
    const incoming=new Set(bulkSet.questions.map(q=>q.question.trim().toLowerCase().replace(/\s+/g," ")));
    for(const savedDoc of existing.docs){
      const saved=savedDoc.data();
      if(String(saved.className)===bulkSet.className&&String(saved.subject||"").trim().toLowerCase()===bulkSet.subject.toLowerCase()&&String(saved.chapter||"").trim().toLowerCase()===bulkSet.chapter.toLowerCase()){
        const old=new Set((saved.questions||[]).map(q=>String(q.question||"").trim().toLowerCase().replace(/\s+/g," ")));
        if([...incoming].some(q=>old.has(q)))throw new Error("Duplicate question already exists in this class, subject and chapter.");
      }
    }
    await addDoc(collection(db,"questionBank"),{...bulkSet,createdBy:user.uid,createdAt:serverTimestamp(),status:"draft",source:"manual-json-import"});
    $("#bulkMessage").textContent="Imported successfully as a draft. Review before publishing.";$("#bulkPreview").classList.add("hidden");$("#bulkFile").value="";bulkSet=null;await loadQuestionBank();
  }catch(error){$("#bulkMessage").textContent=error.message||"Import failed. Check Firestore rules.";}
  finally{btn.disabled=false;}
});

$("#studentLogout").addEventListener("click",()=>signOut(auth));$("#adminLogout").addEventListener("click",()=>signOut(auth));
