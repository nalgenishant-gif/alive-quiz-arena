// Firebase web configuration for Alive Quiz Arena.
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
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const loginView=document.querySelector("#loginView"), homeView=document.querySelector("#homeView"), loginForm=document.querySelector("#loginForm"), loginMessage=document.querySelector("#loginMessage"), classMessage=document.querySelector("#classMessage");
const app=initializeApp(firebaseConfig), auth=getAuth(app), db=getFirestore(app);
function showLogin(){loginView.classList.remove("hidden");homeView.classList.add("hidden");}
onAuthStateChanged(auth,async user=>{if(!user){showLogin();return;}try{const snap=await getDoc(doc(db,"students",user.uid));if(!snap.exists()||snap.data().active!==true){await signOut(auth);loginMessage.textContent="Your student profile is not active. Please contact your teacher.";return;}const student=snap.data();document.querySelector("#welcomeTitle").textContent=`Hello, ${student.firstName||"Student"}`;document.querySelectorAll(".class-card").forEach(card=>{const allowed=String(student.class)===card.dataset.class;card.disabled=!allowed;card.style.opacity=allowed?"1":".35";});loginView.classList.add("hidden");homeView.classList.remove("hidden");}catch(error){console.error(error);loginMessage.textContent="Could not load your student profile. Please contact your teacher.";await signOut(auth);}});
loginForm.addEventListener("submit",async event=>{event.preventDefault();const id=document.querySelector("#studentId").value.trim().toLowerCase(),password=document.querySelector("#password").value;loginMessage.textContent="Signing in…";try{await signInWithEmailAndPassword(auth,`${id}@students.alivequizarena.com`,password);loginMessage.textContent="";}catch(error){loginMessage.textContent="Login failed. Check your Student ID and password, or contact your teacher."; }});
document.querySelector("#logoutBtn").addEventListener("click",()=>signOut(auth));
document.querySelectorAll(".class-card").forEach(card=>card.addEventListener("click",()=>{classMessage.textContent=`Class ${card.dataset.class} selected. Quiz modules will be added in the next build step.`;}));