const firebaseConfig = {
  apiKey: "AIzaSyDxfyavrnlJn64C9Aw5-rKQJD0gSrMucgc",
  authDomain: "alive-quiz-arena.firebaseapp.com",
  projectId: "alive-quiz-arena",
  storageBucket: "alive-quiz-arena.firebasestorage.app",
  messagingSenderId: "184397607793",
  appId: "1:184397607793:web:f74f94760fb71c890f7cd0",
  measurementId: "G-YMQW94W4P9"
};
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const $=s=>document.querySelector(s);
let mode="login";
function setMode(next){
 mode=next; const registering=mode==="register";
 $("#formTitle").textContent=registering?"Create your account.":"Welcome back.";
 $("#formSubtitle").textContent=registering?"Register yourself to join Alive Quiz Arena.":"Sign in with your Student ID.";
 $("#nameField").classList.toggle("hidden",!registering);
 $("#classField").classList.toggle("hidden",!registering);
 $("#confirmField").classList.toggle("hidden",!registering);
 $("#fullName").required=registering; $("#studentClass").required=registering; $("#confirmPassword").required=registering;
 $("#loginTab").classList.toggle("active",!registering); $("#registerTab").classList.toggle("active",registering);
 $("#submitBtn").innerHTML=registering?"Create account <span>→</span>":"Login <span>→</span>";
 $("#helpText").textContent=registering?"Use a unique Student ID. Keep your password private.":"Forgot your password? Contact your teacher.";
 $("#authMessage").textContent="";
}
$("#loginTab").addEventListener("click",()=>setMode("login"));
$("#registerTab").addEventListener("click",()=>setMode("register"));
function studentEmail(id){return `${id.toLowerCase()}@students.alivequizarena.com`;}
onAuthStateChanged(auth,async user=>{
 if(!user){$("#authView").classList.remove("hidden");$("#homeView").classList.add("hidden");return;}
 try{
  const snap=await getDoc(doc(db,"students",user.uid));
  if(!snap.exists()){await signOut(auth);$("#authMessage").textContent="Student profile not found. Please register again or contact support.";return;}
  const s=snap.data();
  $("#welcomeTitle").textContent=`Hello, ${s.firstName||"Student"}`;
  $("#studentMeta").textContent=`Student ID: ${s.studentId||"—"} • Class ${s.class}`;
  $("#authView").classList.add("hidden");$("#homeView").classList.remove("hidden");
 }catch(e){console.error(e);await signOut(auth);$("#authMessage").textContent="Could not load your profile. Please try again.";}
});
$("#authForm").addEventListener("submit",async e=>{
 e.preventDefault(); const id=$("#studentId").value.trim().toUpperCase(),password=$("#password").value;
 const valid=/^[A-Z0-9_-]{4,24}$/.test(id);
 if(!valid){$("#authMessage").textContent="Student ID must be 4–24 characters: letters, numbers, _ or -.";return;}
 $("#submitBtn").disabled=true;$("#authMessage").textContent=mode==="register"?"Creating account…":"Signing in…";
 try{
  if(mode==="register"){
   const name=$("#fullName").value.trim(),cls=$("#studentClass").value,confirm=$("#confirmPassword").value;
   if(name.length<2)throw new Error("Enter your full name.");
   if(password!==confirm)throw new Error("Passwords do not match.");
   const credential=await createUserWithEmailAndPassword(auth,studentEmail(id),password);
   await setDoc(doc(db,"students",credential.user.uid),{
    studentId:id,firstName:name.split(/\s+/)[0],fullName:name,class:cls,active:true,createdAt:serverTimestamp()
   });
   $("#authMessage").textContent="Account created successfully.";
  }else{
   await signInWithEmailAndPassword(auth,studentEmail(id),password);
   $("#authMessage").textContent="";
  }
 }catch(error){
  console.error(error);
  const code=error.code||"";
  if(code==="auth/email-already-in-use")$("#authMessage").textContent="This Student ID is already registered. Please log in instead.";
  else if(code==="auth/invalid-credential")$("#authMessage").textContent="Incorrect Student ID or password.";
  else if(code==="auth/weak-password")$("#authMessage").textContent="Choose a password with at least 6 characters.";
  else $("#authMessage").textContent=error.message||"Could not complete registration. Please try again.";
 }finally{$("#submitBtn").disabled=false;}
});
$("#logoutBtn").addEventListener("click",()=>signOut(auth));
