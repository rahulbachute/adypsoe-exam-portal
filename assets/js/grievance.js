import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";
const $=id=>document.getElementById(id);
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),storage=getStorage(app),provider=new GoogleAuthProvider();
provider.setCustomParameters({prompt:"select_account"});
let signedInUser=null,submitting=false;
function status(el,msg,type=""){el.textContent=msg;el.className="grv-status"+(type?" "+type:"");}
$("grv-signin").addEventListener("click",async()=>{try{await signInWithPopup(auth,provider)}catch(e){status($("grv-login-status"),"Sign-in failed: "+e.message,"error")}});
$("grv-signout").addEventListener("click",()=>signOut(auth));
onAuthStateChanged(auth,user=>{
 signedInUser=user;
 const form=$("grv-form");
 if(user&&user.emailVerified){
  $("grv-login-card").querySelector("h2").textContent="Signed in";
  status($("grv-login-status"),"Signed in as "+(user.email||"verified account")+". Complete the form below.");
  $("grv-signin").classList.add("grv-hidden");$("grv-signout").classList.remove("grv-hidden");
  $("email").value=user.email||"";form.classList.remove("grv-hidden");
 }else{
  $("grv-login-card").querySelector("h2").textContent="Student sign-in";
  status($("grv-login-status"),user?"A verified email account is required. Please sign in with a verified Google account.":"Sign in using your verified Google account to submit a grievance.");
  $("grv-signin").classList.remove("grv-hidden");$("grv-signout").classList.toggle("grv-hidden",!user);form.classList.add("grv-hidden");
 }
});
$("grv-form").addEventListener("reset",()=>{setTimeout(()=>{if(signedInUser)$("email").value=signedInUser.email||"";},0)});
$("grv-form").addEventListener("submit",async e=>{
 e.preventDefault();if(submitting)return;
 if(!signedInUser||!signedInUser.emailVerified){status($("grv-submit-status"),"Please sign in with a verified Google account.","error");return}
 const form=e.currentTarget;if(!form.reportValidity())return;
 const fd=new FormData(form),file=fd.get("attachment");
 if(file&&file.size>0&&(file.size>5*1024*1024||!["application/pdf","image/jpeg","image/png"].includes(file.type))){status($("grv-submit-status"),"Attachment must be PDF, JPG or PNG and must not exceed 5 MB.","error");return}
 const btn=$("grv-submit");submitting=true;btn.disabled=true;btn.textContent="Submitting…";
 status($("grv-submit-status"),"Submitting your grievance securely. Please do not close this page.");
 try{
  const now=new Date(),refNo="ADY-GRV-"+now.getFullYear()+"-"+now.getTime().toString().slice(-8);
  const data={
   referenceNumber:refNo,studentName:String(fd.get("studentName")).trim(),prn:String(fd.get("prn")).trim(),rollNo:String(fd.get("rollNo")).trim(),
   email:signedInUser.email,mobile:String(fd.get("mobile")).trim(),programme:String(fd.get("programme")),department:String(fd.get("department")),
   yearSemester:String(fd.get("yearSemester")).trim(),division:String(fd.get("division")).trim(),
   examType:String(fd.get("examType")),academicYear:String(fd.get("academicYear")),courseName:String(fd.get("courseName")).trim(),
   courseCode:String(fd.get("courseCode")).trim(),examDate:String(fd.get("examDate")),seatNo:String(fd.get("seatNo")).trim(),
   category:String(fd.get("category")),description:String(fd.get("description")).trim(),relief:String(fd.get("relief")).trim(),
   status:"Submitted",assignedTo:"Examination Grievance Redressal Committee",submittedBy:signedInUser.uid,
   submittedAt:serverTimestamp(),attachmentPath:"",attachmentName:"",declaration:true
  };
  const created=await addDoc(collection(db,"examinationGrievances"),data);
  if(file&&file.size>0){
   const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path="examination-grievances/"+created.id+"/"+Date.now()+"-"+safeName;
   await uploadBytes(ref(storage,path),file,{contentType:file.type,customMetadata:{grievanceId:created.id,ownerUid:signedInUser.uid}});
   data.attachmentPath=path;data.attachmentName=safeName;
   // Attachment metadata is stored on the case document only after the upload succeeds.
   const { updateDoc,doc } = await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
   await updateDoc(doc(db,"examinationGrievances",created.id),{attachmentPath:path,attachmentName:safeName});
  }
  form.classList.add("grv-hidden");$("grv-confirmation").classList.remove("grv-hidden");$("grv-reference").textContent=refNo;
  status($("grv-submit-status"),"Grievance submitted successfully.","success");
 }catch(err){status($("grv-submit-status"),"Submission could not be completed: "+(err.message||err)+". Please check your connection and try again. If the grievance appears to have been submitted, contact the Examination Cell before submitting it again.","error")}
 finally{submitting=false;btn.disabled=false;btn.textContent="Submit grievance"}
});
$("grv-new").addEventListener("click",()=>{$("grv-confirmation").classList.add("grv-hidden");$("grv-form").reset();$("grv-form").classList.remove("grv-hidden");});
