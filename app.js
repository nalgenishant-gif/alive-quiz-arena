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
onAuthStateChanged(auth,async user=>{if(!user){showOnly("#authView");return;}if(user.uid===ADMIN_UID){showOnly("#adminView");$("#adminMeta").textContent=`Administrator • ${user.uid}`;await Promise.all([loadQuestionBank(),loadAdminPerformance()]);return;}try{const snap=await getDoc(doc(db,"students",user.uid));if(!snap.exists()){await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Student profile not found. Please register again or contact support.";return;}const s=snap.data();$("#studentWelcome").textContent=`Hello, ${s.firstName||"Student"}`;$("#studentMeta").textContent=`Student ID: ${s.studentId||"—"} • Class ${s.class}`;showOnly("#studentView");await loadStudentQuestionSets(String(s.class));await loadStudentPerformance();}catch(e){console.error(e);await signOut(auth);showOnly("#authView");$("#authMessage").textContent="Could not load your profile. Please try again.";}});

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
    const [setsSnap,performance]=await Promise.all([
      getDocs(query(collection(db,"questionBank"),where("className","==",className),where("status","==","published"))),
      callWorker("my-performance")
    ]);
    root.innerHTML="";
    if(setsSnap.empty){root.textContent="No published practice sets yet. Your teacher will add them soon.";return;}

    const attempts=Array.isArray(performance.attempts)?performance.attempts:[];
    const attemptedBySet=new Map();
    attempts.forEach(a=>{
      if(!a.questionSetId)return;
      const old=attemptedBySet.get(a.questionSetId);
      if(!old || String(a.completedAt||"")>String(old.completedAt||""))attemptedBySet.set(a.questionSetId,a);
    });

    // Organise the published sets into Subject > Chapter > Test folders.
    const subjects=new Map();
    setsSnap.forEach(d=>{
      const data=d.data();
      const subject=data.subject||"Other";
      const chapter=data.chapter||"Uncategorised";
      if(!subjects.has(subject))subjects.set(subject,new Map());
      const chapters=subjects.get(subject);
      if(!chapters.has(chapter))chapters.set(chapter,[]);
      chapters.get(chapter).push({id:d.id,data});
    });

    [...subjects.entries()].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([subject,chapters])=>{
      const subjectFolder=document.createElement("details");
      subjectFolder.className="student-folder subject-folder";
      subjectFolder.open=true;
      const subjectSummary=document.createElement("summary");
      subjectSummary.className="student-folder-summary";
      const subjectName=document.createElement("span");subjectName.textContent=`📚 ${subject}`;
      const chapterCount=document.createElement("small");chapterCount.textContent=`${chapters.size} chapters`;
      subjectSummary.append(subjectName,chapterCount);subjectFolder.append(subjectSummary);

      [...chapters.entries()].sort((a,b)=>a[0].localeCompare(b[0])).forEach(([chapter,sets])=>{
        const chapterFolder=document.createElement("details");
        chapterFolder.className="student-folder chapter-folder";
        const chapterSummary=document.createElement("summary");
        chapterSummary.className="student-folder-summary";
        const chapterName=document.createElement("span");chapterName.textContent=`📁 ${chapter}`;
        const chapterStatus=document.createElement("small");
        const done=sets.filter(x=>attemptedBySet.has(x.id)).length;
        chapterStatus.textContent=`${done}/${sets.length} attempted`;
        chapterSummary.append(chapterName,chapterStatus);chapterFolder.append(chapterSummary);

        sets.sort((a,b)=>String(a.data.createdAt?.seconds||0)-String(b.data.createdAt?.seconds||0));
        sets.forEach(({id,data},index)=>{
          const attempt=attemptedBySet.get(id);
          const testRow=document.createElement("div");testRow.className="bank-item student-test-folder";
          const info=document.createElement("div");info.className="student-test-info";
          const title=document.createElement("b");title.textContent=`📄 Practice Set ${index+1}`;
          const meta=document.createElement("small");meta.textContent=`${data.questions?.length||0} questions`;
          const status=document.createElement("span");
          status.className=`test-status ${attempt?"attempted":"pending"}`;
          status.textContent=attempt?`✓ Attempted • ${attempt.percent}%`:"◷ Pending";
          info.append(title,meta,status);
          const view=document.createElement("button");view.type="button";view.className="secondary bank-view";view.textContent=attempt?"Retake test":"Start test";
          view.addEventListener("click",()=>renderStudentPractice(data,id));
          testRow.append(info,view);chapterFolder.append(testRow);
        });
        subjectFolder.append(chapterFolder);
      });
      root.append(subjectFolder);
    });
  }catch(e){
    console.error(e);
    root.textContent=`Could not load published chapters or attempt status: ${e.message}`;
  }
}
let activeQuiz=null;
let questionTimer=null;
let switchTimer=null;
let quizSubmitting=false;

function clearQuizTimers(){
  if(questionTimer){clearInterval(questionTimer);questionTimer=null;}
  if(switchTimer){clearTimeout(switchTimer);switchTimer=null;}
}

function renderStudentPractice(set,questionSetId){
  clearQuizTimers();
  quizSubmitting=false;
  const root=$("#studentPractice");
  root.innerHTML="";
  root.classList.add("grandmaster-quiz");
  const questions=Array.isArray(set.questions)?set.questions:[];
  if(!questions.length){root.textContent="No questions available in this set.";return;}

  activeQuiz={
    set, questionSetId, questions, index:0, answers:Array(questions.length).fill(null),
    remaining:60, deadline:0, hiddenAt:0, finished:false
  };

  const heading=document.createElement("h2");
  heading.className="quiz-heading";
  heading.textContent=`${set.subject} • ${set.chapter}`;
  const arenaLabel=document.createElement("p");
  arenaLabel.className="quiz-arena-label";
  arenaLabel.textContent="♞  GRANDMASTER CHALLENGE  ♞";

  const top=document.createElement("div");
  top.className="quiz-topline";
  const progress=document.createElement("span");
  progress.className="quiz-progress";
  const timer=document.createElement("span");
  timer.className="quiz-timer";
  timer.setAttribute("aria-live","polite");
  top.append(progress,timer);

  const progressTrack=document.createElement("div");
  progressTrack.className="quiz-progress-track";
  const progressFill=document.createElement("div");
  progressFill.className="quiz-progress-fill";
  progressTrack.append(progressFill);

  const question=document.createElement("h3");
  question.className="quiz-question-text";
  const options=document.createElement("div");
  options.className="quiz-options";
  const feedback=document.createElement("div");
  feedback.className="quiz-feedback";
  feedback.setAttribute("aria-live","polite");
  const actions=document.createElement("div");
  actions.className="quiz-actions";
  const skip=document.createElement("button");
  skip.type="button";skip.className="secondary";skip.textContent="Skip";
  const next=document.createElement("button");
  next.type="button";next.className="primary quiz-next";next.textContent="Next question";
  next.disabled=true;
  actions.append(skip,next);

  const switchNotice=document.createElement("div");
  switchNotice.className="quiz-switch-notice hidden";
  switchNotice.setAttribute("role","alert");

  root.append(arenaLabel,heading,top,progressTrack,question,options,feedback,actions,switchNotice);
  $("#studentPracticePanel").classList.remove("hidden");
  $("#studentPracticePanel").scrollIntoView({behavior:"smooth",block:"start"});

  function updateTimer(){
    if(!activeQuiz||activeQuiz.finished)return;
    const left=Math.max(0,Math.ceil((activeQuiz.deadline-Date.now())/1000));
    timer.textContent=`00:${String(left).padStart(2,"0")}`;
    timer.classList.toggle("urgent",left<=10);
    if(left<=0) advanceQuestion(true);
  }

  function startQuestionClock(){
    if(questionTimer)clearInterval(questionTimer);
    activeQuiz.deadline=Date.now()+activeQuiz.remaining*1000;
    updateTimer();
    questionTimer=setInterval(updateTimer,200);
  }

  function renderCurrentQuestion(){
    if(!activeQuiz||activeQuiz.finished)return;
    const i=activeQuiz.index,q=activeQuiz.questions[i];
    activeQuiz.remaining=40;
    root.dataset.questionNumber=String(i+1);
    progress.textContent=`♟  MOVE ${String(i+1).padStart(2,"0")} / ${String(activeQuiz.questions.length).padStart(2,"0")}`;
    progressFill.style.width=`${((i+1)/activeQuiz.questions.length)*100}%`;
    question.textContent=`Q${i+1}. ${q.question||""}`;
    options.innerHTML="";
    feedback.innerHTML="";
    feedback.className="quiz-feedback";
    next.disabled=true;
    next.textContent=i===activeQuiz.questions.length-1?"Finish quiz":"Next question";
    skip.disabled=false;

    ["A","B","C","D"].forEach(k=>{
      const btn=document.createElement("button");
      btn.type="button";btn.className="secondary quiz-option";
      btn.innerHTML="";
      const letter=document.createElement("span");letter.className="quiz-option-letter";letter.textContent=k;
      const answerText=document.createElement("span");answerText.className="quiz-option-copy";answerText.textContent=q.options?.[k]||"";
      btn.append(letter,answerText);
      btn.addEventListener("click",()=>{
        if(!activeQuiz||activeQuiz.finished||activeQuiz.answers[i]!==null)return;
        activeQuiz.answers[i]=k;
        options.querySelectorAll(".quiz-option").forEach(option=>{
          option.disabled=true;
          const letter=option.querySelector(".quiz-option-letter")?.textContent;
          if(letter===String(q.correctAnswer).toUpperCase())option.classList.add("correct");
          if(letter===k&&k!==String(q.correctAnswer).toUpperCase())option.classList.add("wrong");
        });
        const correct=k===String(q.correctAnswer).toUpperCase();
        feedback.className=`quiz-feedback ${correct?"is-correct":"is-wrong"}`;
        feedback.textContent=`${correct?"Correct!":"Not quite. Correct answer: "+q.correctAnswer+". "}${q.explanation||""}`;
        next.disabled=false;
        skip.disabled=true;
        if(questionTimer){clearInterval(questionTimer);questionTimer=null;}
      });
      options.append(btn);
    });
    startQuestionClock();
  }

  function advanceQuestion(timedOut=false){
    if(!activeQuiz||activeQuiz.finished)return;
    if(questionTimer){clearInterval(questionTimer);questionTimer=null;}
    const i=activeQuiz.index;
    if(activeQuiz.answers[i]===null)activeQuiz.answers[i]=null;
    if(timedOut){
      feedback.className="quiz-feedback is-timeout";
      feedback.textContent="Time is up. Moving to the next question.";
    }
    if(i>=activeQuiz.questions.length-1){submitQuiz("completed");return;}
    activeQuiz.index++;
    renderCurrentQuestion();
  }

  function submitQuiz(reason){
    if(!activeQuiz||activeQuiz.finished||quizSubmitting)return;
    quizSubmitting=true;activeQuiz.finished=true;clearQuizTimers();
    const total=activeQuiz.questions.length;
    const correct=activeQuiz.answers.reduce((n,a,i)=>n+(a===String(activeQuiz.questions[i].correctAnswer).toUpperCase()?1:0),0);
    const attempted=activeQuiz.answers.filter(a=>a!==null).length;
    const wrong=attempted-correct,skipped=total-attempted,percent=Math.round(correct/total*100);
    const attemptId=crypto.randomUUID();
    root.innerHTML="";
    const result=document.createElement("section");result.className="quiz-result";
    const title=document.createElement("h2");title.textContent=reason==="focus-lost"?"Test submitted automatically":"Quiz completed!";
    const score=document.createElement("div");score.className="quiz-score";score.textContent=`${correct} / ${total}`;
    const pct=document.createElement("p");pct.className="quiz-percentage";pct.textContent=`Your score: ${percent}%`;
    const stats=document.createElement("div");stats.className="quiz-result-stats";
    [[correct,"Correct","good"],[wrong,"Wrong","bad"],[skipped,"Skipped","neutral"]].forEach(([value,label,kind])=>{const card=document.createElement("div");card.className=`quiz-stat ${kind}`;const strong=document.createElement("b");strong.textContent=value;const small=document.createElement("span");small.textContent=label;card.append(strong,small);stats.append(card);});
    const note=document.createElement("p");note.className="muted small";note.textContent=reason==="focus-lost"?"The quiz was submitted because the page remained hidden for more than 10 seconds.":"You have completed this question set.";
    const close=document.createElement("button");close.type="button";close.className="primary";close.textContent="Back to chapters";close.addEventListener("click",()=>{$("#studentPracticePanel").classList.add("hidden");$("#studentQuestionBank").scrollIntoView({behavior:"smooth",block:"start"});});
    const saveStatus=document.createElement("p");saveStatus.className="muted small";saveStatus.textContent="Verifying and saving your result…";
    const retry=document.createElement("button");retry.type="button";retry.className="secondary";retry.textContent="Retry saving result";retry.hidden=true;
    result.append(title,score,pct,stats,note,saveStatus,retry,close);root.append(result);
    const saveResult=async()=>{
      retry.disabled=true;retry.hidden=true;saveStatus.textContent="Verifying and saving your result…";saveStatus.className="muted small";
      try{
        if(!activeQuiz.questionSetId)throw new Error("Question set reference missing.");
        const idToken=await auth.currentUser.getIdToken();
        const response=await fetch(WORKER_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${idToken}`},body:JSON.stringify({action:"submit-result",questionSetId:activeQuiz.questionSetId,answers:activeQuiz.answers,reason,attemptId})});
        const data=await response.json();if(!response.ok||!data.success)throw new Error(data.error||"Could not save verified result.");
        const saved=data.result;score.textContent=`${saved.correct} / ${saved.total}`;pct.textContent=`Your score: ${saved.percent}%`;
        [[saved.correct,"Correct","good"],[saved.wrong,"Wrong","bad"],[saved.skipped,"Skipped","neutral"]].forEach(([value,label,kind],i)=>{const card=stats.children[i];if(card){card.querySelector("b").textContent=value;card.className=`quiz-stat ${kind}`;}});
        saveStatus.textContent="Result verified and saved successfully.";saveStatus.className="message success";loadStudentPerformance();
      }catch(err){console.error(err);saveStatus.textContent=`Result could not be saved: ${err.message}`;saveStatus.className="message error";retry.hidden=false;retry.disabled=false;}
    };
    retry.addEventListener("click",saveResult);saveResult();
  }
  skip.addEventListener("click",()=>advanceQuestion(false));
  next.addEventListener("click",()=>advanceQuestion(false));

  activeQuiz.submit=submitQuiz;
  activeQuiz.render=renderCurrentQuestion;
  renderCurrentQuestion();
}

document.addEventListener("visibilitychange",()=>{
  if(!activeQuiz||activeQuiz.finished)return;
  const notice=$("#studentPractice .quiz-switch-notice");
  if(document.hidden){
    activeQuiz.hiddenAt=Date.now();
    if(questionTimer){activeQuiz.remaining=Math.max(0,Math.ceil((activeQuiz.deadline-Date.now())/1000));clearInterval(questionTimer);questionTimer=null;}
    notice?.classList.remove("hidden");
    if(notice)notice.textContent="You left the quiz. Return within 10 seconds or your test will be submitted.";
    switchTimer=setTimeout(()=>{
      if(activeQuiz&&!activeQuiz.finished&&document.hidden)activeQuiz.submit("focus-lost");
    },10000);
  }else{
    const elapsed=Math.floor((Date.now()-activeQuiz.hiddenAt)/1000);
    if(switchTimer){clearTimeout(switchTimer);switchTimer=null;}
    if(notice)notice.classList.add("hidden");
    if(activeQuiz&&!activeQuiz.finished){
      if(elapsed>=10){activeQuiz.submit("focus-lost");return;}
      activeQuiz.remaining=Math.max(0,activeQuiz.remaining-elapsed);
      if(activeQuiz.remaining<=0){
        const nextButton=$("#studentPractice .quiz-next");
        nextButton?.click();
      }else{
        const timer=$("#studentPractice .quiz-timer");
        activeQuiz.deadline=Date.now()+activeQuiz.remaining*1000;
        if(timer){timer.textContent=`00:${String(activeQuiz.remaining).padStart(2,"0")}`;timer.classList.toggle("urgent",activeQuiz.remaining<=10);}
        questionTimer=setInterval(()=>{
          if(!activeQuiz||activeQuiz.finished)return;
          const left=Math.max(0,Math.ceil((activeQuiz.deadline-Date.now())/1000));
          if(timer){timer.textContent=`00:${String(left).padStart(2,"0")}`;timer.classList.toggle("urgent",left<=10);}
          if(left<=0){
            clearInterval(questionTimer);questionTimer=null;
            $("#studentPractice .quiz-next")?.click();
          }
        },200);
      }
    }
  }
});


async function callWorker(action){
  const token=await auth.currentUser.getIdToken();
  const response=await fetch(WORKER_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":`Bearer ${token}`},body:JSON.stringify({action})});
  const data=await response.json();if(!response.ok||!data.success)throw new Error(data.error||"Request failed.");return data;
}
async function loadAdminPerformance(){
  const root=$("#adminPerformanceContent");if(!root)return;
  root.textContent="Loading student performance…";
  try{
    const data=await callWorker("admin-performance"),attempts=data.attempts||[];
    const students={};
    attempts.forEach(a=>{const x=students[a.uid]||{name:a.fullName||a.studentId||"Student",studentId:a.studentId||"—",className:a.className||"—",tests:0,correct:0,total:0,last:""};x.tests++;x.correct+=Number(a.correct||0);x.total+=Number(a.total||0);if(String(a.completedAt||"")>x.last)x.last=a.completedAt||"";students[a.uid]=x;});
    const rows=Object.values(students).sort((a,b)=>(b.total?b.correct/b.total:0)-(a.total?a.correct/a.total:0));
    root.innerHTML="";
    const stats=document.createElement("div");stats.className="performance-stats";
    [[attempts.length,"Tests submitted"],[rows.length,"Active students"],[rows.length?Math.round(attempts.reduce((n,a)=>n+Number(a.correct||0),0)/Math.max(1,attempts.reduce((n,a)=>n+Number(a.total||0),0))*100)+"%":"0%","Overall accuracy"]].forEach(([v,l])=>{const c=document.createElement("div");c.className="performance-stat";const b=document.createElement("b");b.textContent=v;const label=document.createElement("span");label.textContent=l;c.append(b,label);stats.append(c);});
    root.append(stats);
    const heading=document.createElement("h3");heading.textContent="Student-wise summary";root.append(heading);
    if(!rows.length){const empty=document.createElement("p");empty.className="muted small";empty.textContent="No completed tests have been recorded yet.";root.append(empty);return;}
    rows.forEach(x=>{const line=document.createElement("p");line.className="performance-line";line.textContent=`${x.name} • ID ${x.studentId} • Class ${x.className} • ${x.tests} tests • ${x.total?Math.round(x.correct/x.total*100):0}% average`;root.append(line);});
  }catch(e){root.textContent=`Admin performance unavailable: ${e.message}`;}
}

async function loadStudentPerformance(){
  const root=$("#studentPerformanceContent");if(!root)return;
  root.textContent="Loading your performance…";
  try{
    const [mine,board]=await Promise.all([callWorker("my-performance"),callWorker("leaderboard")]);
    root.innerHTML="";
    const ranking=Array.isArray(board.leaderboard)?board.leaderboard:[];
    const myRank=ranking.findIndex(x=>x.uid===auth.currentUser.uid)+1;
    const stats=document.createElement("div");stats.className="performance-stats";
    [[mine.attempts.length,"Tests completed"],[`${mine.averagePercent}%`,"Overall average"],[myRank||"—","Global rank"]].forEach(([v,l])=>{const c=document.createElement("div");c.className="performance-stat";const b=document.createElement("b");b.textContent=v;const label=document.createElement("span");label.textContent=l;c.append(b,label);stats.append(c);});
    root.append(stats);
    const chapterTitle=document.createElement("h3");chapterTitle.textContent="Chapter-wise performance";root.append(chapterTitle);
    if(!mine.chapters.length){const p=document.createElement("p");p.className="muted small";p.textContent="Complete a test to see your chapter performance.";root.append(p);}
    mine.chapters.forEach(x=>{const p=document.createElement("p");p.className="performance-line";p.textContent=`${x.chapter}: ${x.correct}/${x.total} (${x.percent}%) • ${x.tests} tests`;root.append(p);});

    const section=document.createElement("section");section.className="chess-leaderboard";
    const heading=document.createElement("div");heading.className="chess-lb-heading";
    const crown=document.createElement("div");crown.className="chess-lb-crown";crown.textContent="♛";
    const title=document.createElement("h2");title.textContent="GLOBAL LEADERBOARD";
    const subtitle=document.createElement("p");subtitle.textContent="Top performers across all classes";
    const session=document.createElement("span");session.className="chess-session-pill";session.textContent="SESSION 2026–27";
    heading.append(crown,title,subtitle,session);section.append(heading);
    if(!ranking.length){const empty=document.createElement("p");empty.className="chess-empty";empty.textContent="Complete at least 3 tests to qualify for the leaderboard.";section.append(empty);}
    else{
      const podium=document.createElement("div");podium.className="chess-podium";
      const podiumOrder=[{rank:2,cls:"silver",piece:"♜"},{rank:1,cls:"gold",piece:"♚"},{rank:3,cls:"bronze",piece:"♝"}];
      podiumOrder.forEach(slot=>{
        const student=ranking[slot.rank-1];if(!student)return;
        const card=document.createElement("article");card.className=`chess-podium-card ${slot.cls}${student.uid===auth.currentUser.uid?" is-me":""}`;
        const piece=document.createElement("div");piece.className="chess-piece";piece.textContent=slot.piece;
        const medal=document.createElement("div");medal.className="chess-medal";medal.textContent=String(slot.rank);
        const name=document.createElement("h3");name.textContent=student.fullName||"Student";
        const cls=document.createElement("span");cls.className="chess-class";cls.textContent=`Class ${student.className}`;
        const score=document.createElement("strong");score.className="chess-score";score.textContent=`${student.percent}%`;
        const avg=document.createElement("span");avg.className="chess-average-label";avg.textContent="Average score";
        const tests=document.createElement("span");tests.className="chess-tests";tests.textContent=`${student.tests} tests`;
        card.append(piece,medal,name,cls,score,avg,tests);podium.append(card);
      });
      section.append(podium);
      const tableWrap=document.createElement("div");tableWrap.className="chess-ranking-wrap";
      const table=document.createElement("table");table.className="chess-ranking-table";
      const thead=document.createElement("thead"),trh=document.createElement("tr");
      ["Rank","Student","Class","Tests","Average score"].forEach(t=>{const th=document.createElement("th");th.textContent=t;trh.append(th);});thead.append(trh);table.append(thead);
      const tbody=document.createElement("tbody");
      ranking.slice(0,20).forEach((student,i)=>{
        const tr=document.createElement("tr");if(student.uid===auth.currentUser.uid)tr.className="is-me";
        const rank=document.createElement("td");rank.className="chess-rank-cell";rank.textContent=i<3?["♛ 1","♜ 2","♝ 3"][i]:String(i+1);
        const studentCell=document.createElement("td");studentCell.className="chess-student-cell";
        const avatar=document.createElement("span");avatar.className="chess-avatar";avatar.textContent=(student.fullName||"S").trim().charAt(0).toUpperCase();
        const studentName=document.createElement("strong");studentName.textContent=student.fullName||"Student";studentCell.append(avatar,studentName);
        const classCell=document.createElement("td");classCell.textContent=`Class ${student.className}`;
        const testsCell=document.createElement("td");testsCell.textContent=student.tests;
        const scoreCell=document.createElement("td");scoreCell.className="chess-score-cell";
        const pct=document.createElement("strong");pct.textContent=`${student.percent}%`;
        const bar=document.createElement("div");bar.className="chess-progress";const fill=document.createElement("span");fill.style.width=`${Math.max(0,Math.min(100,Number(student.percent)||0))}%`;bar.append(fill);scoreCell.append(pct,bar);
        tr.append(rank,studentCell,classCell,testsCell,scoreCell);tbody.append(tr);
      });
      table.append(tbody);tableWrap.append(table);section.append(tableWrap);
    }
    root.append(section);
  }catch(e){root.textContent=`Performance data unavailable: ${e.message}`;}
}

$("#refreshBank").addEventListener("click",loadQuestionBank);$("#refreshPerformance")?.addEventListener("click",loadStudentPerformance);$("#refreshAdminPerformance")?.addEventListener("click",loadAdminPerformance);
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
