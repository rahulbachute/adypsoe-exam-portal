import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, getDoc, collection, addDoc, updateDoc, setDoc, query, where, orderBy, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { getStorage, ref, uploadBytes, getBlob } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-storage.js";
import { firebaseConfig } from "./firebase-config.js";
const $=id=>document.getElementById(id), message=$("cms-message");
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),storage=getStorage(app),provider=new GoogleAuthProvider();
provider.setCustomParameters({prompt:"select_account"});
let currentAccess=null,currentUser=null;
const deanRoles=["super_admin","content_dean"];
const isDean=()=>!!currentAccess&&deanRoles.includes(currentAccess.role);\nconst canApprove=()=>isDean()||currentAccess?.role==="content_approver";
function say(s){message.textContent=s}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function dateLabel(v){if(!v)return "";const d=new Date(v+"T00:00:00");return Number.isNaN(d.getTime())?v:d.toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"});}
function statusTag(s){return '<span class="cms-status '+esc(s)+'">'+esc(s)+'</span>'}
function itemCard(item,id,review=false){
 const link=item.filePath?'<p><button class="cms-btn secondary" data-download="'+esc(item.filePath)+'">View submitted PDF ↗</button></p>':'';
 const actions=review&&item.status==="draft"?'<div class="cms-actions"><button class="cms-btn" data-approve="'+esc(id)+'">Approve &amp; publish</button><button class="cms-btn danger" data-reject="'+esc(id)+'">Reject</button></div>':'';
 const note=item.reviewNote?'<p class="cms-note">Dean feedback: '+esc(item.reviewNote)+'</p>':'';
 return '<article class="cms-item"><h3>'+esc(item.title)+'</h3><div class="cms-meta">'+esc(item.type)+' · '+esc(item.category)+' · '+esc(item.applicability)+' · '+esc(item.academicYear)+' · '+dateLabel(item.date)+'</div>'+statusTag(item.status)+link+note+actions+'</article>';
}
async function getItems(forDean){
 const base=collection(db,"contentItems");
 const q=forDean?query(base,where("status","==","draft"),orderBy("createdAt","desc")):query(base,where("createdBy","==",currentUser.uid),orderBy("createdAt","desc"));
 const snap=await getDocs(q);return snap.docs.map(d=>({id:d.id,...d.data()}));
}
async function refresh(){
 const own=await getItems(false);$("cms-items").innerHTML=own.length?own.map(x=>itemCard(x,x.id)).join(""):'<p class="cms-note">You have not submitted any content yet.</p>';
 if(isDean()){
  const pending=await getItems(true);$("cms-pending").innerHTML=pending.length?pending.map(x=>itemCard(x,x.id,true)).join(""):'<p class="cms-note">No submissions are awaiting approval.</p>';
 }
}
async function setStatus(id,status){
 const note=status==="rejected"?prompt("Reason for rejection (visible to submitter):"):"";
 if(status==="rejected"&&note===null)return;
 await updateDoc(doc(db,"contentItems",id),{status,reviewNote:note||"",reviewedBy:currentUser.uid,reviewedByEmail:currentUser.email||"",reviewedAt:serverTimestamp(),publishedAt:status==="published"?serverTimestamp():null});
 await refresh();say(status==="published"?"Content approved and published.":"Submission rejected; feedback saved.");
}
$("cms-signin").addEventListener("click",async()=>{try{await signInWithPopup(auth,provider)}catch(e){say(e.message)}});
$("cms-signout").addEventListener("click",()=>signOut(auth));
$("cms-upload-form").addEventListener("submit",async e=>{
 e.preventDefault();const form=e.currentTarget,fd=new FormData(form),file=fd.get("file");
 if(!file||file.type!=="application/pdf"||!file.name.toLowerCase().endsWith(".pdf")){say("Please select a valid PDF file.");return}
 if(file.size>15*1024*1024){say("The PDF exceeds the 15 MB limit.");return}
 const title=String(fd.get("title")).trim(),date=String(fd.get("date"));
 if(!title||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date)){say("Enter a title and valid date.");return}
 const submit=form.querySelector('button[type="submit"]');submit.disabled=true;say("Saving draft and uploading PDF…");
 try{
  const item={type:String(fd.get("type")),title,noticeNumber:String(fd.get("noticeNumber")).trim(),category:String(fd.get("category")),applicability:String(fd.get("applicability")).trim(),academicYear:String(fd.get("academicYear")).trim(),date,summary:String(fd.get("summary")).trim(),status:"draft",createdBy:currentUser.uid,createdByEmail:currentUser.email||"",createdByName:currentAccess.displayName||currentUser.displayName||currentUser.email,createdAt:serverTimestamp(),fileName:file.name,filePath:""};
  const created=await addDoc(collection(db,"contentItems"),item);
  const path="cms/"+created.id+"/"+Date.now()+"-"+file.name.replace(/[^a-zA-Z0-9._-]/g,"_");
  const uploaded=await uploadBytes(ref(storage,path),file,{contentType:"application/pdf",customMetadata:{contentId:created.id}});
  await updateDoc(doc(db,"contentItems",created.id),{filePath:path});
  form.reset();say("Submitted successfully. The item is saved as a draft and is not public until the Dean approves it.");await refresh();
 }catch(err){say("Submission failed: "+(err.message||err));}
 finally{submit.disabled=false}
});
async function downloadPrivatePdf(path){try{const blob=await getBlob(ref(storage,path));const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.target="_blank";a.rel="noopener";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)}catch(err){say("Could not open PDF: "+err.message)}}
$("cms-items").addEventListener("click",e=>{const b=e.target.closest("[data-download]");if(b)downloadPrivatePdf(b.dataset.download)});
$("cms-pending").addEventListener("click",async e=>{
 const b=e.target.closest("[data-download]");if(b){await downloadPrivatePdf(b.dataset.download);return}
 const approve=e.target.closest("[data-approve]"),reject=e.target.closest("[data-reject]");
 try{if(approve)await setStatus(approve.dataset.approve,"published");if(reject)await setStatus(reject.dataset.reject,"rejected")}catch(err){say("Review action failed: "+err.message)}
});
$("cms-user-form").addEventListener("submit",async e=>{
 e.preventDefault();const fd=new FormData(e.currentTarget),uid=String(fd.get("uid")).trim(),email=String(fd.get("email")).trim().toLowerCase(),displayName=String(fd.get("displayName")).trim(),role=String(fd.get("role"));
 if(!uid||!email||!displayName)return;
 try{await setDoc(doc(db,"authorisedUsers",uid),{active:true,role:"content_associate",displayName,email,allowedTools:["content-management"],createdBy:currentUser.uid,createdAt:serverTimestamp()});
 $("cms-user-message").textContent="Associate authorised. They can now sign in and submit drafts.";e.currentTarget.reset();}
 catch(err){$("cms-user-message").textContent="Could not authorise associate: "+err.message;}
});
onAuthStateChanged(auth,async user=>{
 currentUser=user;
 if(!user){$("cms-workspace").classList.add("cms-hidden");$("cms-login").classList.remove("cms-hidden");say("Sign in with your institutional Google account to continue.");return}
 try{
  if(!user.emailVerified)throw new Error("A verified Google account is required.");
  const snap=await getDoc(doc(db,"authorisedUsers",user.uid));if(!snap.exists())throw new Error("This account has not been authorised for content management.");
  currentAccess=snap.data();if(currentAccess.active!==true||!["super_admin","content_dean","content_associate","content_approver"].includes(currentAccess.role))throw new Error("Your account does not have content-management permission.");
  $("cms-login").classList.add("cms-hidden");$("cms-workspace").classList.remove("cms-hidden");
  $("cms-user").textContent=currentAccess.displayName||user.email;$("cms-role").textContent=currentAccess.role==="content_associate"?"Associate – upload drafts only":currentAccess.role==="content_approver"?"Content Approver – review, approve and publish":"Dean / Content Administrator";
  if(canApprove()){$("cms-review").classList.remove("cms-hidden");$("queue-heading").textContent="My submissions and drafts"}\n  if(isDean())$("cms-users").classList.remove("cms-hidden");
  say("Signed in and authorised. Associate submissions require approval by the Dean or a person delegated by the Dean.");await refresh();
 }catch(err){currentAccess=null;say(err.message);await signOut(auth);$("cms-login").classList.remove("cms-hidden")}
});
