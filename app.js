const firebaseConfig={apiKey:"AIzaSyDxfyavrnlJn64C9Aw5-rKQJD0gSrMucgc",authDomain:"alive-quiz-arena.firebaseapp.com",projectId:"alive-quiz-arena",storageBucket:"alive-quiz-arena.firebasestorage.app",messagingSenderId:"184397607793",appId:"1:184397607793:web:f74f94760fb71c890f7cd0",measurementId:"G-YMQW94W4P9"};
import{initializeApp}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import{getAuth,createUserWithEmailAndPassword,signInWithEmailAndPassword,onAuthStateChanged,signOut}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import{getFirestore,doc,getDoc,setDoc,collection,addDoc,getDocs,query,where,orderBy,serverTimestamp,updateDoc}from"https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),$=s=>document.querySelector(s);
const ADMIN_UID="jOe1eAWwjQfVgTHLBgT3GtMOd202";
const WORKER_URL="https://alive-quiz-ai.nalgenishant.workers.dev";
let mode="login",generatedSet=null;

function setMode(next){mode=next;const r=mode==="register";$("#formTitle").textContent=r?"Create your account.":"Welcome back." ;$("#formSubtitle").textContent=r?"Register yourself to join Alive Quiz Arena.":"Sign in with your Student ID." ;$("#nameField").classList.toggle("hidden",!r);$("#classField").classList.toggle("hidden",!r);$("#confirmField").classList.toggle("hidden",!r);$("#fullName").required=r;$("#studentClass").required=r;$("#confirmPassword").required=r;$("#loginTab").classList.toggle("active",!r);$("#registerTab").classList.toggle("active",r);$("#submitBtn").textContent=r?"Create account →":"Login →";$("#helpText").textContent=r?"Use a unique Student ID. Keep your password private.":"Forgot your password? Contact your teacher.";}
$("#loginTab").addEventListener("click",()=>setMode("login"));$("#registerTab").addEventListener("click",()=>setMode("register"));
const studentEmail=id=>`${id.toLowerCase()}@students.alivequizarena.com`;
function showOnly(id){["#authView","#studentView","#adminView"].forEach(x=>$(x).classList.add("hidden"));$(id).classList.remove("hidden");}
onAuthStateChanged(auth,async user=>{if(!user){showOnly("#authView");return;}if(user.uid===ADMIN_UID){showOnly("#adminView");$("#adminMeta").textContent=`Administrator • ${user.uid}`;await loadQuestionBank();return;}try{const snap=await getDoc(doc(db,"students",user.uid));if(!snap.exists()){await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Student profile not found. Please register again or contact support.";return;}const s=snap.data();$("#studentWelcome").textContent=`Hello, ${s.firstName||"Student"}`;$("#studentMeta").textContent=`Student ID: ${s.studentId||"—"} • Class ${s.class}`;showOnly("#studentView");await loadStudentQuestionSets(String(s.class));}catch(e){console.error(e);await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Could not load your profile. Please try again.";}});

$("#authForm").addEventListener("submit",async e=>{e.preventDefault();const id=$("#studentId").value.trim().toUpperCase(),password=$("#password").value;if(!/^[A-Z0-9_-]{4,24}$/.test(id)){$("#authMessage").textContent="Student ID must be 4–24 characters: letters, numbers, _ or -.";return;}$("#submitBtn").disabled=true;$("#authMessage").textContent=mode==="register"?"Creating account…":"Signing in…";try{if(mode==="register"){const name=$("#fullName").value.trim(),cls=$("#studentClass").value;if(name.length<2)throw new Error("Enter your full name.");if(password!==$("#confirmPassword").value)throw new Error("Passwords do not match.");const c=await createUserWithEmailAndPassword(auth,studentEmail(id),password);await setDoc(doc(db,"students",c.user.uid),{studentId:id,firstName:name.split(/\s+/)[0],fullName:name,class:cls,active:true,createdAt:serverTimestamp()});}else await signInWithEmailAndPassword(auth,studentEmail(id),password);}catch(error){const code=error.code||"";$("#authMessage").textContent=code==="auth/email-already-in-use"?"This Student ID is already registered. Please log in instead.":code==="auth/invalid-credential"?"Incorrect Student ID or password.":error.message||"Could not complete registration.";}finally{$("#submitBtn").disabled=false;}});

let activeQuestionSetId=null;
function renderQuestionSet(set,id){
  activeQuestionSetId=id||null;
  const root=$("#savedQuestionPreview");root.innerHTML="";
  (set.questions||[]).forEach((q,i)=>{
    const article=document.createElement("article");article.className="question";
    const title=document.createElement("b");title.textContent=`Q${i+1}. ${q.question||""}`;
    const list=document.createElement("ol");
    ["A","B","C","D"].forEach(k=>{const li=document.createElement("li");li.textContent=`${k}. ${q.options?.[k]||""}`;list.append(li);});
    const answer=document.createElement("p");answer.className="answer";answer.textContent=`Correct answer: ${q.correctAnswer||"Not specified"}`;
    const explanation=document.createElement("p");explanation.className="muted small";explanation.textContent=`Explanation: ${q.explanation||"No explanation provided."}`;
    article.append(title,list,answer,explanation);root.append(article);
  });
  $("#savedSetMeta").textContent=`Class ${set.className} • ${set.subject} • ${set.chapter} • ${(set.questions||[]).length} questions • ${set.status||"Draft"}`;
  const actions=$("#questionSetActions");actions.innerHTML="";
  const toggle=document.createElement("button");toggle.type="button";toggle.className="primary";
  toggle.textContent=set.status==="published"?"Unpublish set":"Publish set";
  toggle.addEventListener("click",async()=>{
    if(!activeQuestionSetId)return;
    toggle.disabled=true;
    try{
      const next=set.status==="published"?"draft":"published";
      await updateDoc(doc(db,"questionBank",activeQuestionSetId),{status:next});
      set.status=next;
      $("#savedSetMeta").textContent=`Class ${set.className} • ${set.subject} • ${set.chapter} • ${(set.questions||[]).length} questions • ${next}`;
      toggle.textContent=next==="published"?"Unpublish set":"Publish set";
      await loadQuestionBank();
      $("#questionSetMessage").textContent=next==="published"?"Published. Students in this class can now see this set.":"Unpublished. Students can no longer see this set.";
    }catch(err){$("#questionSetMessage").textContent="Could not update status. Check Firestore rules and try again.";console.error(err);}
    finally{toggle.disabled=false;}
  });
  actions.append(toggle);$("#questionSetMessage").textContent="";
  $("#savedQuestionPanel").classList.remove("hidden");$("#savedQuestionPanel").scrollIntoView({behavior:"smooth",block:"start"});
}
async function loadQuestionBank(){
  const root=$("#questionBankList");root.textContent="Loading…";
  try{
    const snap=await getDocs(query(collection(db,"questionBank"),orderBy("createdAt","desc")));
    root.innerHTML="";
    if(snap.empty){root.textContent="No saved question sets yet.";return;}
    snap.forEach(d=>{
      const v=d.data(),item=document.createElement("div");item.className="bank-item";
      const info=document.createElement("div"),b=document.createElement("b"),small=document.createElement("small"),view=document.createElement("button");
      b.textContent=`Class ${v.className} • ${v.subject}`;
      small.textContent=`${v.chapter} • ${v.questions?.length||0} questions • ${v.status||"Draft"}`;
      view.type="button";view.className="secondary bank-view";view.textContent="View questions";
      view.addEventListener("click",()=>renderQuestionSet(v,d.id));
      info.append(b,small);item.append(info,view);root.append(item);
    });
  }catch(e){root.textContent="Could not load bank. Check Firestore rules.";}
}
async function loadStudentQuestionSets(className){
  const root=$("#studentQuestionBank");root.textContent="Loading published chapters…";
  try{
    const snap=await getDocs(query(collection(db,"questionBank"),where("className","==",className),where("status","==","published")));
    root.innerHTML="";
    if(snap.empty){root.textContent="No published practice sets yet. Your teacher will add them soon.";return;}
    snap.forEach(d=>{
      const v=d.data(),item=document.createElement("div");item.className="bank-item";
      const info=document.createElement("div"),b=document.createElement("b"),small=document.createElement("small"),view=document.createElement("button");
      b.textContent=`${v.subject} • ${v.chapter}`;small.textContent=`${v.questions?.length||0} questions`;
      view.type="button";view.className="secondary";view.textContent="View questions";
      view.addEventListener("click",()=>renderStudentPractice(v));
      info.append(b,small);item.append(info,view);root.append(item);
    });
  }catch(e){console.error(e);root.textContent="Could not load published questions. Check Firestore rules and indexes.";}
}
function renderStudentPractice(set){
  const root=$("#studentPractice");root.innerHTML="";
  const heading=document.createElement("h2");heading.textContent=`${set.subject} • ${set.chapter}`;
  root.append(heading);
  (set.questions||[]).forEach((q,i)=>{
    const article=document.createElement("article");article.className="question";
    const title=document.createElement("b");title.textContent=`Q${i+1}. ${q.question||""}`;
    article.append(title);
    ["A","B","C","D"].forEach(k=>{
      const label=document.createElement("button");label.type="button";label.className="secondary practice-option";
      label.textContent=`${k}. ${q.options?.[k]||""}`;label.style.display="block";label.style.width="100%";label.style.textAlign="left";label.style.marginTop="8px";
      label.addEventListener("click",()=>{
        article.querySelectorAll(".practice-option").forEach(x=>x.disabled=true);
        const result=document.createElement("p");result.className="answer";
        result.textContent=k===q.correctAnswer?`Correct! ${q.explanation||""}`:`Not quite. Correct answer: ${q.correctAnswer}. ${q.explanation||""}`;
        article.append(result);
      });
      article.append(label);
    });
    root.append(article);
  });
  $("#studentPracticePanel").classList.remove("hidden");$("#studentPracticePanel").scrollIntoView({behavior:"smooth",block:"start"});
}
$("#refreshBank").addEventListener("click",loadQuestionBank);
$("#closeSavedPreview").addEventListener("click",()=>$("#savedQuestionPanel").classList.add("hidden"));
$("#closeStudentPractice").addEventListener("click",()=>$("#studentPracticePanel").classList.add("hidden"));


function normalizeQuestionText(value){
  return String(value||"").normalize("NFKC").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().replace(/\s+/g," ");
}
$("#bulkUploadForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const file=$("#bulkJsonFile").files[0],msg=$("#bulkUploadMessage"),btn=$("#bulkUploadBtn");
  if(!file){msg.textContent="Please select a JSON file.";return;}
  if(file.size>2*1024*1024){msg.textContent="File is larger than 2 MB. Please upload a smaller JSON file.";return;}
  btn.disabled=true;msg.textContent="Reading and validating JSON…";
  try{
    const payload=JSON.parse(await file.text());
    const {className,subject,chapter,questions}=payload||{};
    if(!["10","11","12"].includes(String(className)))throw new Error("className must be 10, 11 or 12.");
    if(typeof subject!=="string"||!subject.trim())throw new Error("A valid subject is required.");
    if(typeof chapter!=="string"||!chapter.trim())throw new Error("A valid chapter is required.");
    if(!Array.isArray(questions)||questions.length===0)throw new Error("questions must be a non-empty array.");
    const localSeen=new Set();
    for(let i=0;i<questions.length;i++){
      const q=questions[i],n=i+1;
      if(!q||typeof q.question!=="string"||!q.question.trim())throw new Error(`Question ${n}: question text is missing.`);
      const key=normalizeQuestionText(q.question);
      if(localSeen.has(key))throw new Error(`Question ${n}: duplicate question text exists inside this JSON file.`);
      localSeen.add(key);
      if(!q.options||!["A","B","C","D"].every(k=>typeof q.options[k]==="string"&&q.options[k].trim()))throw new Error(`Question ${n}: all four options A, B, C and D are required.`);
      if(!["A","B","C","D"].includes(String(q.correctAnswer).toUpperCase()))throw new Error(`Question ${n}: correctAnswer must be A, B, C or D.`);
      if(typeof q.explanation!=="string"||!q.explanation.trim())throw new Error(`Question ${n}: explanation is required.`);
    }
    msg.textContent="Checking existing question bank for duplicates…";
    const existing=await getDocs(collection(db,"questionBank"));
    const targetClass=String(className),targetSubject=subject.trim().toLowerCase(),targetChapter=chapter.trim().toLowerCase();
    const existingTexts=new Set();
    existing.forEach(d=>{
      const v=d.data();
      if(String(v.className)===targetClass&&String(v.subject||"").trim().toLowerCase()===targetSubject&&String(v.chapter||"").trim().toLowerCase()===targetChapter){
        (v.questions||[]).forEach(q=>existingTexts.add(normalizeQuestionText(q.question)));
      }
    });
    const duplicate=questions.findIndex(q=>existingTexts.has(normalizeQuestionText(q.question)));
    if(duplicate>=0)throw new Error(`Duplicate question already exists in this class, subject and chapter (Question ${duplicate+1}). No data was uploaded.`);
    await addDoc(collection(db,"questionBank"),{
      className:targetClass,subject:subject.trim(),chapter:chapter.trim(),questions,
      createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),status:"draft"
    });
    msg.textContent=`Success! ${questions.length} questions uploaded as a draft.`;
    $("#bulkJsonFile").value="";
    await loadQuestionBank();
  }catch(err){
    console.error("Bulk upload error:",err);
    msg.textContent=err instanceof SyntaxError?"Invalid JSON file. Please check the JSON syntax.":(err.message||"Upload failed.");
  }finally{btn.disabled=false;}
});

$("#generatorForm").addEventListener("submit",async e=>{e.preventDefault();const user=auth.currentUser;if(!user)return;const className=$("#className").value,subject=$("#subject").value.trim(),chapter=$("#chapter").value.trim(),count=Number($("#count").value);if(WORKER_URL.startsWith("REPLACE_")){$("#generatorMessage").textContent="First add your exact Cloudflare Worker URL in app.js.";return;}$("#generateBtn").disabled=true;$("#generatorMessage").textContent="Gemini is preparing your questions…";try{const token=await user.getIdToken(true),res=await fetch(WORKER_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},body:JSON.stringify({className,subject,chapter,count})}),data=await res.json();if(!res.ok)throw new Error(data.details||data.error||"Generation failed.");if(!Array.isArray(data.questions)||data.questions.length!==count)throw new Error("Unexpected question count.");generatedSet={className,subject,chapter,questions:data.questions};$("#generatedMeta").textContent=`Class ${className} • ${subject} • ${chapter} • ${count} questions`;renderPreview(data.questions);$("#generatedPanel").classList.remove("hidden");$("#generatorMessage").textContent="Generated. Review before saving.";}catch(err){$("#generatorMessage").textContent=err.message||"Generation failed.";}finally{$("#generateBtn").disabled=false;}});
function renderPreview(qs){const root=$("#questionPreview");root.innerHTML="";qs.forEach((q,i)=>{const a=document.createElement("article");a.className="question";const b=document.createElement("b");b.textContent=`Q${i+1}. ${q.question||""}`;const ol=document.createElement("ol");["A","B","C","D"].forEach(k=>{const li=document.createElement("li");li.textContent=`${k}. ${q.options?.[k]||""}`;ol.append(li);});const p=document.createElement("p");p.className="answer";p.textContent=`Correct: ${q.correctAnswer||"?"} — ${q.explanation||""}`;a.append(b,ol,p);root.append(a);});}
$("#saveQuestions").addEventListener("click",async()=>{if(!generatedSet)return;const btn=$("#saveQuestions");btn.disabled=true;try{await addDoc(collection(db,"questionBank"),{...generatedSet,createdBy:auth.currentUser.uid,createdAt:serverTimestamp(),status:"draft"});$("#generatorMessage").textContent="Saved to Question Bank as draft." ;$("#generatedPanel").classList.add("hidden");generatedSet=null;await loadQuestionBank();}catch(e){$("#generatorMessage").textContent="Save failed. Publish the updated Firestore rules first.";}finally{btn.disabled=false;}});
$("#studentLogout").addEventListener("click",()=>signOut(auth));$("#adminLogout").addEventListener("click",()=>signOut(auth));
