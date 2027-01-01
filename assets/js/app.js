const appUrl="https://play.google.com/store/apps/details?id=com.adypsoe.exam";
const erpUrl="https://adypsoe.org/login.php";
const instituteUrl="https://www.adypsoe.in/";
const navGroups=[
 {label:"Home",items:[["Home","index.html"]]},
 {label:"Students",items:[["Student Corner","student-corner.html"],["Student Examination Handbook","student-examination-handbook.html"],["Examination Grievance","examination-grievance.html"],["Examination App",appUrl]]},
 {label:"Faculty",items:[["Faculty Corner","faculty-corner.html"],["Faculty Examination Guidelines","faculty-examination-guidelines.html"],["CIE-I MidSem Guidelines","cie-i-guidelines.html"],["CIE-II CCE Guidelines","cie-ii-guidelines.html"]]},
 {label:"Examination",items:[["Notices & Circulars","notices.html"],["Autonomous Timetable","timetable.html"],["Autonomous Framework","autonomous-examination.html"],["Examination Regulations","examination-regulations.html"],["Downloads","downloads.html"]]},
 {label:"Examination Tools",items:[["Examination Tools","tools.html"],["Tools Login","login.html"]]},
 {label:"Portals",items:[["ERP Portal",erpUrl],["Institute Website",instituteUrl]]},
 {label:"Contact",items:[["Contact","contact.html"]]}
];
const current=location.pathname.split("/").pop()||"index.html";
const external=[appUrl,erpUrl,instituteUrl];
const header=document.getElementById("site-header");
if(header){
 const links=items=>items.map(([label,url])=>'<a href="'+url+'" '+(external.includes(url)?'target="_blank" rel="noopener noreferrer"':'')+' class="'+(current===url?'active':'')+'">'+label+'</a>').join("");
 header.innerHTML='<header class="site-header"><div class="container header-inner"><button class="menu-toggle" aria-label="Toggle navigation" aria-expanded="false">☰</button><nav class="main-nav" aria-label="Main navigation">'+navGroups.map((group,i)=>{
  const active=group.items.some(([,url])=>current===url);
  if(group.items.length===1)return '<a class="nav-single '+(active?'active':'')+'" href="'+group.items[0][1]+'">'+group.label+'</a>';
  return '<div class="nav-group '+(active?'active':'')+'"><button class="nav-trigger" type="button" aria-expanded="false">'+group.label+' <span aria-hidden="true">▾</span></button><div class="nav-dropdown">'+links(group.items)+'</div></div>';
 }).join("")+'</nav></div></header>';
 const toggle=header.querySelector(".menu-toggle"),nav=header.querySelector(".main-nav");
 toggle.addEventListener("click",()=>{const open=nav.classList.toggle("open");toggle.setAttribute("aria-expanded",String(open));toggle.textContent=open?"×":"☰"});
 header.querySelectorAll(".nav-trigger").forEach(btn=>btn.addEventListener("click",()=>{const group=btn.closest(".nav-group"),open=group.classList.toggle("expanded");btn.setAttribute("aria-expanded",String(open));header.querySelectorAll(".nav-group").forEach(other=>{if(other!==group){other.classList.remove("expanded");other.querySelector(".nav-trigger").setAttribute("aria-expanded","false")}})}));
 document.addEventListener("click",e=>{if(!header.contains(e.target))header.querySelectorAll(".nav-group").forEach(g=>{g.classList.remove("expanded");g.querySelector(".nav-trigger").setAttribute("aria-expanded","false")})});
}
const footer=document.getElementById("site-footer");
if(footer)footer.innerHTML=`<footer class="site-footer"><div class="container"><div class="footer-grid"><div><h3>ADYPSOE Autonomous Examination Section</h3><p>Official information portal for autonomous examination notices, schedules, regulations, guidelines and academic examination services.</p></div><div><h3>Students</h3><div class="footer-links"><a href="student-corner.html">Student Corner</a><a href="student-examination-handbook.html">Student Examination Handbook</a><a href="${appUrl}" target="_blank" rel="noopener noreferrer">Download Examination App</a><a href="notices.html">Notices &amp; Circulars</a></div></div><div><h3>Faculty &amp; Examination</h3><div class="footer-links"><a href="faculty-corner.html">Faculty Corner</a><a href="faculty-examination-guidelines.html">Faculty Examination Guidelines</a><a href="cie-i-guidelines.html">CIE-I MidSem Guidelines</a><a href="cie-ii-guidelines.html">CIE-II CCE Guidelines</a><a href="timetable.html">Autonomous Timetable</a><a href="autonomous-examination.html">Examination Framework</a><a href="examination-regulations.html">Examination Regulations R-26</a><a href="downloads.html">Downloads</a></div></div><div><h3>Tools &amp; Institutional Portals</h3><div class="footer-links"><a href="tools.html">Examination Tools</a><a href="login.html">Tools Login</a><a href="cms.html">Staff Content Management</a><a href="${erpUrl}" target="_blank" rel="noopener noreferrer">ERP Portal ↗</a><a href="${instituteUrl}" target="_blank" rel="noopener noreferrer">Institute Website ↗</a><a href="contact.html">Contact Us</a></div></div></div><div class="footer-bottom"><span>© <span id="year"></span> ADYPSOE · Autonomous Examination Section</span><span>Official examination information portal</span></div></div></footer>`;
const year=document.getElementById("year");if(year)year.textContent=new Date().getFullYear();
// Homepage notices are populated from approved Firestore content by home-notices.js.
