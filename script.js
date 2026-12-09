"use strict";

const STORAGE_KEY = "iskolastic.workspace.v1";
const LETTERS = ["A", "B", "C", "D"];
const SAMPLE = {
  id: "sample-cs-foundations",
  title: "Introduction to Computer Science",
  subject: "Computer Science",
  difficulty: "Beginner",
  description: "A foundational review of computer science concepts, from hardware and data structures to algorithms and the web.",
  status: "published",
  createdAt: "2026-11-17T00:00:00.000Z",
  updatedAt: "2026-11-17T00:00:00.000Z",
  isSample: true,
  questions: [
    {type:"mcq",text:"What does CPU stand for?",options:["Central Processing Unit","Computer Processing Utility","Core Power Unit","Central Program Uplink"],correct:"A",explanation:"CPU stands for Central Processing Unit. It executes program instructions and performs arithmetic, logic, control, and input/output operations."},
    {type:"mcq",text:"Which data structure follows a Last-In, First-Out (LIFO) principle?",options:["Queue","Linked List","Stack","Binary Tree"],correct:"C",explanation:"A stack follows LIFO: the last item added is the first item removed."},
    {type:"mcq",text:"What is the binary representation of decimal 10?",options:["1100","1010","1001","0110"],correct:"B",explanation:"Decimal 10 is 8 + 2, which is 1010 in binary."},
    {type:"mcq",text:"In object-oriented programming, what does encapsulation mean?",options:["Inheriting properties from a parent class","Bundling data and methods while controlling access to internal details","Overriding parent class methods","Using multiple classes in one program"],correct:"B",explanation:"Encapsulation groups related data and behavior and controls access to an object's internal state."},
    {type:"mcq",text:"What is the average-case time complexity of binary search?",options:["O(n)","O(n²)","O(log n)","O(n log n)"],correct:"C",explanation:"Binary search halves the remaining search space after each comparison, giving it logarithmic time complexity. The input must be sorted."},
    {type:"mcq",text:"Which protocol is primarily used to transfer web pages?",options:["FTP","SMTP","HTTP / HTTPS","SSH"],correct:"C",explanation:"HTTP and its encrypted counterpart HTTPS are used by browsers and web servers to exchange web resources."},
    {type:"mcq",text:"What does RAM stand for?",options:["Read Access Memory","Random Access Memory","Rapid Application Module","Read-And-Memory"],correct:"B",explanation:"RAM means Random Access Memory. It is volatile working memory used by programs and data currently in use."},
    {type:"mcq",text:"In HTML, which element creates a hyperlink?",options:["<link>","<href>","<a>","<url>"],correct:"C",explanation:"The anchor element, written as <a>, creates hyperlinks. Its href attribute specifies the destination."},
    {type:"mcq",text:"Which sorting algorithm has an average-case time complexity of O(n log n)?",options:["Bubble Sort","Selection Sort","Insertion Sort","Merge Sort"],correct:"D",explanation:"Merge Sort uses divide and conquer to achieve O(n log n) average-case time complexity."},
    {type:"mcq",text:"What is an IP address?",options:["A unique name for software applications","A numerical label assigned to a device on a network","The speed of an internet connection","A processor architecture"],correct:"B",explanation:"An Internet Protocol address identifies a network interface and helps route data to the correct destination."}
  ]
};

let state = loadState();
let currentPage = "overview";
let activeExamId = null;
let activeAnswers = {};
let latestAttemptId = null;
let myFilter = "all";
let pendingConfirm = null;
let lastFocus = null;
let toastTimer = null;

/* ---------- motion helpers ---------- */
const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const navQuery = window.matchMedia("(max-width: 900px)");
const reducedMotion = () => motionQuery.matches;
const scrollBehavior = () => reducedMotion() ? "auto" : "smooth";
const scrollLocks = new Set();
function lockScroll(key,on){
  if(on) scrollLocks.add(key); else scrollLocks.delete(key);
  document.documentElement.classList.toggle("scroll-locked",scrollLocks.size>0);
}
function scrollToTop(smooth){
  try { window.scrollTo({top:0,behavior:smooth&&!reducedMotion()?"smooth":"instant"}); }
  catch(error){ window.scrollTo(0,0); }
}
/* Restart a one-shot CSS animation by class; the class is removed when it ends. */
function pulse(node,cls){
  node.classList.remove(cls); void node.getBoundingClientRect(); node.classList.add(cls);
  if(node._pulseEnd) node.removeEventListener("animationend",node._pulseEnd);
  node._pulseEnd=e=>{ if(e.target!==node) return; node.classList.remove(cls); node.removeEventListener("animationend",node._pulseEnd); };
  node.addEventListener("animationend",node._pulseEnd);
}
/* Staggered entrance for freshly rendered content (tab switches, new rows). */
function enter(node,step=0){
  node.style.setProperty("--d",`${Math.min(step,6)*40}ms`);
  node.classList.add("enter");
  const done=e=>{ if(e.target!==node) return; node.classList.remove("enter"); node.style.removeProperty("--d"); node.removeEventListener("animationend",done); };
  node.addEventListener("animationend",done);
}
function setLabel(id,text){
  const node=document.getElementById(id);
  if(node.textContent===text) return;
  node.textContent=text; pulse(node,"text-in");
}

/* ---------- scroll reveals ---------- */
const REVEAL_TARGETS=[
  ".page-no",".page-heading .eyebrow",".page-heading h1",".page-heading .page-intro",".page-heading > .button",
  ".welcome-row .eyebrow",".welcome-row h1",".welcome-row .page-intro",".welcome-orbit",
  ".quick-card",".section-heading",".stat-card",".panel",".bottom-tip",
  ".library-controls",".results-caption",".segmented",".exam-card",
  ".builder-toolbar",".builder-question",
  ".taking-title",".progress-track","#taking-questions",
  ".result-page-top",".result-summary-item",".review-card"
].join(",");
const REVEAL_STEP=45, REVEAL_MAX_STEPS=6, REVEAL_DURATION=380;
let revealObserver=null;
function revealEnabled(){ return "IntersectionObserver" in window && !reducedMotion(); }
function clearReveal(node){
  clearTimeout(node._revealTimer);
  node.removeAttribute("data-reveal"); node.classList.remove("is-in"); node.style.removeProperty("--d");
}
function showReveal(node,step){
  const delay=Math.min(step,REVEAL_MAX_STEPS)*REVEAL_STEP;
  node.style.setProperty("--d",`${delay}ms`);
  node.classList.add("is-in");
  node._revealTimer=setTimeout(()=>clearReveal(node),REVEAL_DURATION+delay+120);
}
function onReveal(entries){
  const batch=entries.filter(e=>e.isIntersecting).map(e=>e.target);
  batch.sort((a,b)=>a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING?-1:1);
  batch.forEach((node,i)=>{ revealObserver.unobserve(node); showReveal(node,i); });
}
/* replay=true on view changes; false when the same view re-renders (no re-animation). */
function registerReveals(page,replay){
  if(revealObserver) revealObserver.disconnect();
  document.querySelectorAll("[data-reveal]").forEach(clearReveal);
  const root=document.getElementById(`page-${page}`);
  if(!root||!replay||!revealEnabled()) return;
  if(!revealObserver) revealObserver=new IntersectionObserver(onReveal,{rootMargin:"0px 0px -6% 0px",threshold:0.01});
  root.querySelectorAll(REVEAL_TARGETS).forEach(node=>{ node.setAttribute("data-reveal",""); revealObserver.observe(node); });
}

function clone(value){ return JSON.parse(JSON.stringify(value)); }
function loadState(){
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if(saved && Array.isArray(saved.exams) && Array.isArray(saved.attempts) && Array.isArray(saved.savedIds)){
      const sampleIndex = saved.exams.findIndex(e => e.id === SAMPLE.id);
      if(sampleIndex < 0) saved.exams.unshift(clone(SAMPLE)); else saved.exams[sampleIndex] = clone(SAMPLE);
      return saved;
    }
  } catch(error){ console.warn("Could not read local workspace:", error); }
  return {exams:[clone(SAMPLE)],attempts:[],savedIds:[]};
}
function persist(){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch(error){ toast("Unable to save. Browser storage may be full.", true); }
}
function el(tag, className, text){
  const node = document.createElement(tag);
  if(className) node.className = className;
  if(text !== undefined && text !== null) node.textContent = String(text);
  return node;
}
function makeButton(label, className, handler){
  const b = el("button", className, label); b.type="button"; if(handler) b.addEventListener("click",handler); return b;
}
const SVG_NS="http://www.w3.org/2000/svg";
function icon(name){
  const svg=document.createElementNS(SVG_NS,"svg"),use=document.createElementNS(SVG_NS,"use");
  svg.setAttribute("class",`icon icon-${name}`);svg.setAttribute("viewBox","0 0 24 24");
  svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
  use.setAttribute("href",`#i-${name}`);svg.append(use);return svg;
}
function withIcon(button,name){button.append(icon(name));return button;}
function iconBox(className,name){const box=el("div",className);box.append(icon(name));return box;}
function iconButton(name,className,label,handler){const b=makeButton("",className,handler);b.setAttribute("aria-label",label);b.append(icon(name));return b;}
function emptyState(symbol,title,copy,actionLabel,action){
  const wrap=el("div","empty-state"); wrap.append(iconBox("empty-symbol",symbol),el("h3","",title),el("p","",copy));
  if(actionLabel) wrap.append(makeButton(actionLabel,"button button-outline",action));
  return wrap;
}
function toast(message,isError=false){
  const box=document.getElementById("toast"); box.textContent=message;
  box.classList.toggle("error",isError); box.classList.add("show");
  clearTimeout(toastTimer); toastTimer=setTimeout(()=>box.classList.remove("show"),2800);
}
function formatDate(value){
  if(!value) return "Date unavailable";
  const date=new Date(value);
  if(Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"});
}
function getExam(id){ return state.exams.find(exam=>exam.id===id); }
function getAttempts(id){ return state.attempts.filter(a=>a.examId===id); }
function plural(n,one,many){ return `${n} ${n===1?one:many}`; }
function average(values){ return values.length ? Math.round(values.reduce((a,b)=>a+b,0)/values.length) : 0; }
function pageLabel(page){ return ({overview:"Overview",create:"Create examination",explore:"Explore examinations","my-exams":"My examinations",analytics:"Results and analytics",saved:"Saved examinations",taking:"Practice session",result:"Result"})[page]||"Overview"; }
const PAGE_NO={overview:1,create:2,explore:3,"my-exams":4,analytics:5,saved:6};
function showPage(page){
  const changed=page!==currentPage;
  currentPage=page;
  document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id===`page-${page}`));
  document.querySelectorAll(".nav-link").forEach(b=>{const on=b.dataset.page===page;b.classList.toggle("active",on);if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current");});
  setLabel("page-index",PAGE_NO[page]?`0${PAGE_NO[page]} / 06`:(page==="taking"?"In session":"Review"));
  setLabel("current-page-label",pageLabel(page));
  setSidebar(false,{restoreFocus:document.getElementById("sidebar").contains(document.activeElement)});
  scrollToTop(!changed);
  if(page==="overview") renderOverview();
  if(page==="explore") renderExplore();
  if(page==="my-exams") renderMyExams();
  if(page==="analytics") renderAnalytics();
  if(page==="saved") renderSaved();
  registerReveals(page,changed);
}
function setSidebar(open,{restoreFocus=false}={}){
  const sidebar=document.getElementById("sidebar"),scrim=document.getElementById("nav-scrim"),toggle=document.getElementById("mobile-menu"),main=document.querySelector(".main-area");
  const next=Boolean(open)&&navQuery.matches, was=sidebar.classList.contains("open");
  sidebar.classList.toggle("open",next);
  scrim.classList.toggle("open",next);
  main.toggleAttribute("inert",next);
  toggle.setAttribute("aria-expanded",String(next));
  toggle.setAttribute("aria-label",next?"Close navigation":"Open navigation");
  lockScroll("nav",next);
  if(was&&!next&&restoreFocus&&navQuery.matches) toggle.focus({preventScroll:true});
}
function statCard(label,value,foot){
  const card=el("div","stat-card"); card.append(el("div","stat-label",label),el("div","stat-value",value),el("div","stat-foot",foot)); return card;
}
function renderOverview(){
  const completed=state.attempts, avg=average(completed.map(a=>a.percent));
  const stats=document.getElementById("overview-stats"); stats.replaceChildren(
    statCard("EXAMINATIONS CREATED",state.exams.filter(e=>!e.isSample).length,"Examinations you have created"),
    statCard("EXAMINATIONS COMPLETED",completed.length,"Practice sessions submitted"),
    statCard("AVERAGE SCORE",completed.length?`${avg}%`:"—",completed.length?"Across all attempts":"No completed attempts"),
    statCard("SAVED EXAMINATIONS",state.savedIds.length,"Examinations saved for later")
  );
  const recent=document.getElementById("recent-activity"); recent.replaceChildren();
  const items=[...completed].sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt)).slice(0,4);
  if(!items.length) recent.append(emptyState("arrow-up-right","No activity recorded","Complete an examination to view scores and history.","Explore examinations",()=>showPage("explore")));
  else items.forEach(a=>{
    const exam=getExam(a.examId); const row=el("div","activity-row");
    row.append(iconBox("activity-symbol","check"));
    const copy=el("div","activity-copy"); copy.append(el("strong","",exam?.title||"Deleted examination"),el("small","",`${formatDate(a.completedAt)} · ${a.correct}/${a.total} correct`));
    row.append(copy,el("div","activity-score",`${a.percent}%`)); recent.append(row);
  });
  const cont=document.getElementById("continue-list"); cont.replaceChildren();
  const candidates=state.exams.filter(e=>e.status==="published").sort((a,b)=>new Date(b.updatedAt)-new Date(a.updatedAt)).slice(0,3);
  if(!candidates.length) cont.append(el("p","empty-copy","Publish an examination to display it here."));
  else candidates.forEach(exam=>{
    const row=el("div","continue-item"),copy=el("div","continue-copy");
    copy.append(el("strong","",exam.title),el("small","",`${plural(exam.questions.length,"question","questions")} · ${exam.subject||"General"}`));
    row.append(iconBox("activity-symbol","doc"),copy,makeButton("Practice","mini-action",()=>startExam(exam.id))); cont.append(row);
  });
}
function examCard(exam,showOwnerActions=false){
  const card=el("article","exam-card");
  const top=el("div","exam-card-top"); top.append(iconBox("subject-icon",iconFor(exam.subject)));
  const saved=state.savedIds.includes(exam.id);
  const save=iconButton("heart",saved?"card-menu saved":"card-menu",saved?"Remove from saved examinations":"Save examination",()=>toggleSaved(exam.id,save));
  save.setAttribute("aria-pressed",String(saved)); if(saved) save.querySelector(".icon").classList.add("is-filled"); top.append(save);
  card.append(top,el("div","exam-subject",exam.subject||"GENERAL"),el("h3","",exam.title),el("p","exam-description",exam.description||"A self-directed practice examination."));
  const meta=el("div","exam-meta"); meta.append(el("span","",plural(exam.questions.length,"question","questions")),el("span","",plural(getAttempts(exam.id).length,"attempt","attempts")));
  card.append(meta);
  const bottom=el("div","exam-card-bottom"); bottom.append(el("span",`difficulty ${exam.difficulty||"Not specified"}`,exam.difficulty||"Not specified"));
  const actions=el("div","card-actions");
  if(showOwnerActions && !exam.isSample){
    actions.append(makeButton("Edit", "",()=>editExam(exam.id)));
    actions.append(makeButton(exam.status==="draft"?"Publish":"Practice","",()=>exam.status==="draft"?publishDraft(exam.id):startExam(exam.id)));
  } else actions.append(withIcon(makeButton("Start practice","",()=>startExam(exam.id)),"arrow-up-right"));
  bottom.append(actions); card.append(bottom); return card;
}
function iconFor(subject=""){
  const s=subject.toLowerCase();
  if(s.includes("computer")||s.includes("program")) return "code";
  if(s.includes("math")) return "sigma";
  if(s.includes("science")) return "flask";
  if(s.includes("english")||s.includes("language")) return "book";
  if(s.includes("history")) return "clock";
  return "spark";
}
function renderExplore(){
  const search=document.getElementById("explore-search").value.trim().toLowerCase();
  const subject=document.getElementById("explore-subject").value;
  const difficulty=document.getElementById("explore-difficulty").value;
  const list=state.exams.filter(e=>e.status==="published"&&(!search||`${e.title} ${e.subject} ${e.description}`.toLowerCase().includes(search))&&(!subject||e.subject===subject)&&(!difficulty||e.difficulty===difficulty));
  const grid=document.getElementById("explore-grid"); grid.replaceChildren();
  document.getElementById("explore-count").textContent=`${list.length} ${list.length===1?"examination":"examinations"} available`;
  if(!list.length) grid.append(emptyState("search","No matching examinations","Revise the search criteria or create a new examination.","Create examination",()=>openBuilder()));
  else list.forEach(e=>grid.append(examCard(e)));
  const select=document.getElementById("explore-subject"),current=select.value;
  const subjects=[...new Set(state.exams.filter(e=>e.status==="published").map(e=>e.subject).filter(Boolean))].sort();
  select.replaceChildren(new Option("All subjects",""),...subjects.map(s=>new Option(s,s))); select.value=subjects.includes(current)?current:"";
}
function renderMyExams(){
  const all=state.exams.filter(e=>!e.isSample);
  document.getElementById("my-count-all").textContent=all.length;
  const list=all.filter(e=>myFilter==="all"||e.status===myFilter);
  const grid=document.getElementById("my-exams-grid"); grid.replaceChildren();
  if(!list.length) grid.append(emptyState("doc",myFilter==="draft"?"No drafts available":"No examinations created","Create an examination to convert study material into a reusable practice resource.","Create examination",()=>openBuilder()));
  else list.forEach(e=>grid.append(examCard(e,true)));
}
function renderSaved(){
  const grid=document.getElementById("saved-grid"); grid.replaceChildren();
  const list=state.exams.filter(e=>state.savedIds.includes(e.id)&&e.status==="published");
  if(!list.length) grid.append(emptyState("heart","No saved examinations","Save examinations from the Explore examinations page for quick access.","Explore examinations",()=>showPage("explore")));
  else list.forEach(e=>grid.append(examCard(e)));
}
function setSavedVisual(button,saved){
  button.classList.toggle("saved",saved);
  button.setAttribute("aria-pressed",String(saved));
  button.setAttribute("aria-label",saved?"Remove from saved examinations":"Save examination");
  const glyph=button.querySelector(".icon");
  if(glyph){ glyph.classList.toggle("is-filled",saved); if(saved) pulse(glyph,"pop"); }
}
function toggleSaved(id,button){
  const saved=!state.savedIds.includes(id);
  state.savedIds=saved?[...state.savedIds,id]:state.savedIds.filter(x=>x!==id);
  persist(); toast(saved?"Added to saved examinations.":"Removed from saved examinations.");
  if(currentPage==="saved"&&!saved){
    const card=button&&button.closest(".exam-card");
    if(card&&!reducedMotion()){ card.classList.add("is-leaving"); setTimeout(()=>{ if(currentPage==="saved") renderSaved(); },220); }
    else renderSaved();
    return;
  }
  if(button&&button.isConnected) setSavedVisual(button,saved);
  else if(currentPage==="explore") renderExplore();
}
function renderAnalytics(){
  const attempts=state.attempts, avg=average(attempts.map(a=>a.percent));
  const stats=document.getElementById("analytics-stats"); stats.replaceChildren(
    statCard("TOTAL ATTEMPTS",attempts.length,"Completed practice sessions"),
    statCard("AVERAGE SCORE",attempts.length?`${avg}%`:"—","Across all completed attempts"),
    statCard("HIGHEST SCORE",attempts.length?`${Math.max(...attempts.map(a=>a.percent))}%`:"—","Best recorded result"),
    statCard("EXAMINATIONS IN LIBRARY",state.exams.length,"Includes the sample examination")
  );
  const sorted=[...attempts].sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt)).slice(0,7).reverse();
  const history=document.getElementById("score-history"); history.replaceChildren();
  if(!sorted.length) history.append(emptyState("chart","No scores available","Score history will appear after the first completed examination."));
  else sorted.forEach((a,bi)=>{
    const row=el("div","score-bar-row"); row.append(el("span","",formatDate(a.completedAt)));
    const track=el("div","bar-track"),fill=el("i"); fill.style.width=`${a.percent}%`; fill.style.setProperty("--bi",bi); track.append(fill);
    row.append(track,el("strong","",`${a.percent}%`)); history.append(row);
  });
  const groups={}; attempts.forEach(a=>{const exam=getExam(a.examId);const key=exam?.subject||"General";(groups[key]??=[]).push(a.percent);});
  const subjectBox=document.getElementById("subject-performance"); subjectBox.replaceChildren();
  const subjects=Object.entries(groups).sort((a,b)=>average(b[1])-average(a[1]));
  if(!subjects.length) subjectBox.append(emptyState("sigma","No subject data available","Complete several examinations to compare performance by subject."));
  else subjects.forEach(([name,scores],bi)=>{
    const row=el("div","score-bar-row"); row.append(el("span","",name));
    const track=el("div","bar-track"),fill=el("i"); fill.style.width=`${average(scores)}%`; fill.style.setProperty("--bi",bi); track.append(fill);
    row.append(track,el("strong","",`${average(scores)}%`)); subjectBox.append(row);
  });
  const table=document.getElementById("attempt-history"); table.replaceChildren();
  const recent=[...attempts].sort((a,b)=>new Date(b.completedAt)-new Date(a.completedAt));
  if(!recent.length) table.append(emptyState("arrow-up-right","No attempts recorded","Completed examinations and scores will be listed here."));
  else recent.forEach(a=>{
    const exam=getExam(a.examId),row=el("div","history-row"),copy=el("div");
    copy.append(el("strong","",exam?.title||"Deleted examination"),el("small","",`${formatDate(a.completedAt)} · ${a.correct}/${a.total} correct`));
    row.append(copy,el("div","history-score",`${a.percent}%`),withIcon(makeButton("Review","",()=>showAttempt(a.id)),"arrow-up-right")); table.append(row);
  });
}

function openBuilder(exam=null){
  document.getElementById("exam-form").reset();
  document.getElementById("exam-title").removeAttribute("aria-invalid");
  document.getElementById("builder-heading").textContent=exam?"Edit examination":"Create examination";
  document.getElementById("exam-title").value=exam?.title||"";
  document.getElementById("exam-subject").value=exam?.subject||"";
  document.getElementById("exam-difficulty").value=exam?.difficulty||"Not specified";
  document.getElementById("exam-description").value=exam?.description||"";
  document.getElementById("exam-form").dataset.editId=exam?.id||"";
  builderQuestions=exam?clone(exam.questions):[blankQuestion()];
  renderBuilderQuestions(); showPage("create");
}
let builderQuestions=[];
function blankQuestion(){return {type:"mcq",text:"",options:["","","",""],correct:"",explanation:""};}
const TF_OPTIONS=["True","False"];
function clearQuestionError(card){card.classList.remove("invalid");card.querySelectorAll(".builder-error").forEach(n=>n.remove());}
function renderBuilderQuestions(opts={}){
  const list=document.getElementById("question-builder-list"); list.replaceChildren();
  document.getElementById("question-count").textContent=builderQuestions.length;
  builderQuestions.forEach((q,index)=>{
    const card=el("article","builder-question"); card.dataset.index=index;
    const refs={}; card._refs=refs;
    card.addEventListener("input",()=>clearQuestionError(card));
    card.addEventListener("change",()=>clearQuestionError(card));
    const head=el("div","builder-question-top"); head.append(el("strong","",`QUESTION ${String(index+1).padStart(2,"0")}`));
    const actions=el("div","question-actions");
    actions.append(iconButton("arrow-up","icon-button","Move question up",()=>moveQuestion(index,-1)),iconButton("arrow-down","icon-button","Move question down",()=>moveQuestion(index,1)),iconButton("x","icon-button danger","Remove question",()=>removeQuestion(index)));
    head.append(actions); card.append(head);
    const grid=el("div","builder-question-grid"); refs.promptHost=grid;
    const prompt=el("label",""); prompt.append(el("span","builder-label","Question text"));
    const textarea=el("textarea"); textarea.placeholder="Enter a clear and unambiguous question"; textarea.value=q.text; textarea.addEventListener("input",()=>q.text=textarea.value); prompt.append(textarea); refs.prompt=textarea;
    const type=el("label",""); type.append(el("span","builder-label","Question type"));
    const select=el("select"); [["mcq","Multiple choice"],["truefalse","True or false"],["short","Identification"]].forEach(([v,t])=>select.add(new Option(t,v)));
    select.value=q.type;
    select.addEventListener("change",()=>{
      const next=select.value;
      if(q.type==="mcq") q._opts=q.options.slice();
      q.type=next; q.correct="";
      q.options=next==="truefalse"?TF_OPTIONS.slice():next==="short"?[]:(q._opts||["","","",""]);
      renderBuilderQuestions({focusType:index});
    });
    type.append(select); grid.append(prompt,type); card.append(grid);
    if(q.type==="mcq"){
      const label=el("span","builder-label","Answer options");
      const options=el("div","option-editor"); refs.optionsHost=options; refs.options=[];
      q.options.forEach((value,oi)=>{
        const wrap=el("label","option-edit");wrap.append(el("span","",LETTERS[oi]));
        const input=el("input");input.value=value;input.placeholder=`Option ${LETTERS[oi]}`;input.maxLength=180;input.addEventListener("input",()=>q.options[oi]=input.value);wrap.append(input);options.append(wrap);refs.options.push(input);
      });card.append(label,options);
      const correct=el("div","correct-select");correct.append(el("label","","CORRECT ANSWER"));
      const answer=el("select");answer.setAttribute("aria-label","Correct answer");
      const none=new Option("Select the correct answer","");none.disabled=true;answer.add(none);
      LETTERS.forEach(l=>answer.add(new Option(`Option ${l}`,l)));
      answer.selectedIndex=LETTERS.indexOf(q.correct)+1;
      answer.addEventListener("change",()=>q.correct=answer.value);correct.append(answer);card.append(correct);
      refs.correct=answer; refs.correctHost=correct;
    } else if(q.type==="truefalse"){
      const label=el("span","builder-label","Correct answer");
      const group=el("div","option-editor");group.setAttribute("role","radiogroup");group.setAttribute("aria-label","Correct answer");
      const hint=el("p","correct-hint");
      const buttons=TF_OPTIONS.map((text,oi)=>{
        const b=makeButton("","answer-option",()=>{q.correct=LETTERS[oi];sync();pulse(b.querySelector(".option-letter"),"pop");});
        b.setAttribute("role","radio");b.append(el("span","option-letter",LETTERS[oi]),el("span","",text));return b;
      });
      const sync=()=>{
        buttons.forEach((b,oi)=>{const on=q.correct===LETTERS[oi];b.classList.toggle("selected",on);b.setAttribute("aria-checked",String(on));});
        const i=LETTERS.indexOf(q.correct);hint.textContent=i===0||i===1?`Correct answer: ${TF_OPTIONS[i]}`:"No correct answer selected.";
      };
      group.append(...buttons);sync();card.append(label,group,hint);
      refs.correct=buttons[0]; refs.correctHost=hint;
    } else {
      const correct=el("label",""); refs.correctHost=correct; correct.append(el("span","builder-label","Accepted answer"));
      const input=el("input");input.value=q.correct||"";input.placeholder="Enter the accepted answer";input.addEventListener("input",()=>q.correct=input.value);correct.append(input);card.append(correct);
      refs.correct=input;
    }
    const explain=el("label","builder-explain");explain.append(el("span","builder-label","Explanation (shown after submission)"));
    const exp=el("textarea");exp.value=q.explanation||"";exp.placeholder="Explain the concept or the reason this answer is correct";exp.addEventListener("input",()=>q.explanation=exp.value);explain.append(exp);card.append(explain);
    list.append(card);
  });
  if(opts.enter!==undefined&&list.children[opts.enter]) enter(list.children[opts.enter]);
  if(opts.focusType!==undefined) list.children[opts.focusType]?.querySelector("select")?.focus({preventScroll:true});
}
function moveQuestion(index,delta){
  const target=index+delta;if(target<0||target>=builderQuestions.length)return;
  const list=document.getElementById("question-builder-list");
  const before=[...list.children].map(card=>card.getBoundingClientRect().top);
  [builderQuestions[index],builderQuestions[target]]=[builderQuestions[target],builderQuestions[index]];
  renderBuilderQuestions();
  const cards=[...list.children];
  cards[target]?.querySelector(`.question-actions .icon-button:nth-child(${delta<0?1:2})`)?.focus({preventScroll:true});
  if(reducedMotion()||typeof cards[0]?.animate!=="function")return;
  /* FLIP: both cards glide from their old positions to their new ones */
  [[target,before[index],true],[index,before[target],false]].forEach(([i,from,moving])=>{
    const card=cards[i];if(!card)return;
    const dy=from-card.getBoundingClientRect().top;if(!dy)return;
    if(moving)card.classList.add("moving");
    const run=card.animate([{transform:`translateY(${dy}px)`},{transform:"none"}],{duration:320,easing:"cubic-bezier(.65,0,.35,1)"});
    const finish=()=>card.classList.remove("moving");
    run.finished.then(finish,finish);
  });
}
function removeQuestion(index){
  const list=document.getElementById("question-builder-list");
  const pending=list.querySelectorAll(".is-leaving").length;
  if(builderQuestions.length-pending<=1){toast("An examination requires at least one question.",true);return;}
  const q=builderQuestions[index],card=list.children[index];
  const commit=()=>{const i=builderQuestions.indexOf(q);if(i<0)return;builderQuestions.splice(i,1);renderBuilderQuestions();};
  if(!card||reducedMotion()){commit();return;}
  card.classList.add("is-leaving");
  setTimeout(commit,200);
}
function flagQuestion(i,hostKey,focusEl,message){
  const card=document.querySelectorAll("#question-builder-list .builder-question")[i];
  if(card){
    clearQuestionError(card); void card.getBoundingClientRect(); card.classList.add("invalid");
    const err=el("p","builder-error",message); err.setAttribute("role","alert");err.prepend(icon("alert"));
    const host=card._refs&&card._refs[hostKey]; if(host) host.after(err); else card.append(err);
    card.scrollIntoView({behavior:scrollBehavior(),block:"center"});
    if(focusEl) focusEl.focus({preventScroll:true});
  }
  toast(message,true);
}
function validateBuilder(){
  document.querySelectorAll("#question-builder-list .builder-question").forEach(clearQuestionError);
  const title=document.getElementById("exam-title").value.trim();
  const titleInput=document.getElementById("exam-title");titleInput.removeAttribute("aria-invalid");
  if(!title){toast("Enter an examination title.",true);titleInput.setAttribute("aria-invalid","true");pulse(titleInput,"pulse");titleInput.focus();return null;}
  if(!builderQuestions.length){toast("Add at least one question.",true);return null;}
  const cards=document.querySelectorAll("#question-builder-list .builder-question");
  for(let i=0;i<builderQuestions.length;i++){
    const q=builderQuestions[i],refs=cards[i]?._refs||{};
    if(!q.text.trim()){flagQuestion(i,"promptHost",refs.prompt,`Enter the text for question ${i+1}.`);return null;}
    if(q.type==="mcq"){
      if(q.options.length!==4||q.options.some(o=>!o.trim())){flagQuestion(i,"optionsHost",(refs.options||[]).find((_,oi)=>!q.options[oi]?.trim()),`Complete all four answer options for question ${i+1}.`);return null;}
      if(!LETTERS.includes(q.correct)){flagQuestion(i,"correctHost",refs.correct,`Select the correct answer for question ${i+1}.`);return null;}
    } else if(q.type==="truefalse"){
      if(q.correct!=="A"&&q.correct!=="B"){flagQuestion(i,"correctHost",refs.correct,`Select True or False as the correct answer for question ${i+1}.`);return null;}
    } else if(!String(q.correct||"").trim()){
      flagQuestion(i,"correctHost",refs.correct,`Enter the accepted answer for question ${i+1}.`);return null;
    }
  }
  const questions=clone(builderQuestions).map(({_opts,...q})=>q.type==="truefalse"?{...q,options:TF_OPTIONS.slice()}:q);
  return {title,subject:document.getElementById("exam-subject").value.trim()||"General",difficulty:document.getElementById("exam-difficulty").value,description:document.getElementById("exam-description").value.trim(),questions};
}
function saveBuilder(status){
  const data=validateBuilder();if(!data)return;
  const editId=document.getElementById("exam-form").dataset.editId;
  if(editId){
    const existing=getExam(editId);if(!existing)return;
    Object.assign(existing,data,{status,updatedAt:new Date().toISOString()});
  } else {
    state.exams.push({...data,id:`exam-${Date.now()}-${Math.random().toString(36).slice(2,7)}`,status,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()});
  }
  persist();toast(status==="published"?"Examination published to this workspace.":"Draft saved on this device.");
  document.getElementById("exam-form").dataset.editId="";
  showPage("my-exams");
}
function editExam(id){const exam=getExam(id);if(exam)openBuilder(exam);}
function publishDraft(id){const exam=getExam(id);if(exam){exam.status="published";exam.updatedAt=new Date().toISOString();persist();renderMyExams();toast("Draft published.");}}

function startExam(id){
  const exam=getExam(id);if(!exam||exam.status!=="published")return;
  activeExamId=id;activeAnswers={};
  document.getElementById("taking-subject").textContent=exam.subject||"GENERAL";
  document.getElementById("taking-title").textContent=exam.title;
  document.getElementById("taking-description").textContent=exam.description||"Respond to each question below.";
  renderTaking();showPage("taking");
}
function renderTaking(){
  const exam=getExam(activeExamId);if(!exam)return;
  const container=document.getElementById("taking-questions");container.replaceChildren();
  exam.questions.forEach((q,i)=>{
    const card=el("article","take-question");card.id=`take-q-${i}`;
    const head=el("div","take-question-head");head.append(el("span","",`QUESTION ${String(i+1).padStart(2,"0")}`),el("span","",typeLabel(q.type)));card.append(head,el("h3","",q.text));
    if(q.type==="mcq"||q.type==="truefalse"){
      const opts=el("div","answer-options");
      q.options.forEach((option,oi)=>{
        const letter=LETTERS[oi];
        const button=makeButton("",`answer-option${activeAnswers[i]===letter?" selected":""}`,()=>{
          activeAnswers[i]=letter;
          card.querySelectorAll(".answer-option").forEach(optionButton=>{optionButton.classList.remove("selected");optionButton.setAttribute("aria-pressed","false");});
          button.classList.add("selected");button.setAttribute("aria-pressed","true");pulse(button.querySelector(".option-letter"),"pop");
          updateTakingProgress(exam);
        });
        button.setAttribute("aria-pressed",String(activeAnswers[i]===letter));
        button.append(el("span","option-letter",letter),el("span","",option));opts.append(button);
      });card.append(opts);
    }else{
      const input=el("input","answer-text");input.placeholder="Enter your response";input.value=activeAnswers[i]||"";input.addEventListener("input",()=>{activeAnswers[i]=input.value;updateTakingProgress(exam);});card.append(input);
    }
    container.append(card);
  });
  const jump=document.getElementById("question-jump-list");jump.replaceChildren();const grid=el("div","jump-grid");
  exam.questions.forEach((_,i)=>grid.append(makeButton(String(i+1),"",()=>{const target=document.getElementById(`take-q-${i}`);target.scrollIntoView({behavior:scrollBehavior(),block:"start"});pulse(target,"flash");})));
  jump.append(grid);updateTakingProgress(exam);
}
function typeLabel(type){return type==="mcq"?"MULTIPLE CHOICE":type==="truefalse"?"TRUE OR FALSE":"IDENTIFICATION";}
function isAnswered(answer){
  return answer!==undefined&&answer!==null&&String(answer).trim()!=="";
}
function updateTakingProgress(exam){
  const answered=exam.questions.filter((_,i)=>isAnswered(activeAnswers[i])).length;
  document.getElementById("taking-progress").textContent=`${answered} of ${exam.questions.length} answered`;
  document.getElementById("taking-progress-bar").style.setProperty("--p",String(answered/exam.questions.length));
  const buttons=document.querySelectorAll("#question-jump-list button");
  buttons.forEach((b,i)=>b.classList.toggle("done",isAnswered(activeAnswers[i])));
}
function normalized(value){return String(value??"").trim().toLowerCase().replace(/\s+/g," ");}
function answerIsCorrect(q,answer){
  if(q.type==="short")return normalized(answer)===normalized(q.correct);
  return answer===q.correct;
}
function submitAttempt(){
  const exam=getExam(activeExamId);if(!exam)return;
  const missing=exam.questions.reduce((arr,_,i)=>{if(!isAnswered(activeAnswers[i]))arr.push(i+1);return arr;},[]);
  if(missing.length){toast(`Respond to all questions before submitting. Unanswered: ${missing.slice(0,5).join(", ")}${missing.length>5?"…":""}`,true);return;}
  const results=exam.questions.map((q,i)=>({question:clone(q),answer:activeAnswers[i],correct:answerIsCorrect(q,activeAnswers[i])}));
  const correct=results.filter(r=>r.correct).length;
  const attempt={id:`attempt-${Date.now()}`,examId:exam.id,completedAt:new Date().toISOString(),correct,total:results.length,percent:Math.round(correct/results.length*100),results};
  state.attempts.push(attempt);persist();latestAttemptId=attempt.id;renderResult(attempt);showPage("result");
}
function renderResult(attempt){
  const exam=getExam(attempt.examId);
  document.getElementById("result-score").replaceChildren(document.createTextNode(String(attempt.correct)),el("span","",`/${attempt.total}`));
  document.getElementById("result-percent").textContent=`${attempt.percent}%`;
  document.getElementById("result-message").textContent=attempt.percent===100?"Excellent performance.":attempt.percent>=80?"Strong understanding demonstrated.":attempt.percent>=60?"Satisfactory progress. Continue to address the remaining gaps.":"Further review is recommended. Revise the material and try again.";
  document.getElementById("result-subtitle").textContent=`${exam?.title||"Examination"} · Completed ${formatDate(attempt.completedAt)}`;
  document.getElementById("result-meter-fill").style.width=`${attempt.percent}%`;
  const summary=document.getElementById("result-summary");summary.replaceChildren();
  [[attempt.correct,"Correct answers"],[attempt.total-attempt.correct,"Incorrect responses"],[attempt.total,"Total questions"]].forEach(([v,l])=>{const item=el("div","result-summary-item");item.append(el("strong","",v),el("small","",l));summary.append(item);});
  const review=document.getElementById("result-review");review.replaceChildren();
  attempt.results.forEach((r,i)=>{
    const card=el("article","review-card"),head=el("div","review-head");const status=el("span",r.correct?"correct":"incorrect");status.append(icon(r.correct?"check":"x"),document.createTextNode(r.correct?"CORRECT":"INCORRECT"));head.append(el("span","",`QUESTION ${i+1}`),status);card.append(head,el("p","review-question",r.question.text));
    const given=r.question.type==="mcq"||r.question.type==="truefalse"?r.question.options[LETTERS.indexOf(r.answer)]||"—":r.answer;
    const expected=r.question.type==="mcq"||r.question.type==="truefalse"?r.question.options[LETTERS.indexOf(r.question.correct)]||"—":r.question.correct;
    const answerRow=(label,value,cls)=>{const p=el("p",`review-answer ${cls}`);p.append(el("b","",label),el("span","",value));return p;};
    card.append(answerRow("Your response",given,r.correct?"is-given":"is-given is-wrong"),answerRow("Correct answer",expected,"is-expected"));
    if(r.question.explanation)card.append(el("div","review-explanation",r.question.explanation));
    review.append(card);
  });
}
function showAttempt(id){
  const attempt=state.attempts.find(a=>a.id===id);if(!attempt)return;
  latestAttemptId=id;renderResult(attempt);showPage("result");
}
function confirmLeave(){
  if(!activeExamId){showPage("explore");return;}
  pendingConfirm=()=>{activeExamId=null;activeAnswers={};showPage("explore");};
  lastFocus=document.activeElement;
  document.getElementById("confirm-modal").classList.add("is-open");
  lockScroll("modal",true);
  document.getElementById("confirm-cancel").focus();
}
function closeConfirm(){
  const modal=document.getElementById("confirm-modal"),wasOpen=modal.classList.contains("is-open");
  modal.classList.remove("is-open");lockScroll("modal",false);pendingConfirm=null;
  if(wasOpen&&lastFocus){lastFocus.focus();lastFocus=null;}
}

function wireEvents(){
  const toggle=document.getElementById("mobile-menu"),sidebar=document.getElementById("sidebar"),modal=document.getElementById("confirm-modal");
  document.querySelectorAll("[data-page]").forEach(b=>b.addEventListener("click",e=>{e.preventDefault();const page=b.dataset.page;if(page==="create"){if(currentPage==="create")setSidebar(false,{restoreFocus:true});else openBuilder();return;}showPage(page);}));
  document.querySelectorAll("[data-action]").forEach(b=>b.addEventListener("click",()=>b.dataset.action==="create"?openBuilder():showPage(b.dataset.action)));
  toggle.addEventListener("click",()=>setSidebar(toggle.getAttribute("aria-expanded")!=="true"));
  document.getElementById("nav-scrim").addEventListener("click",()=>setSidebar(false,{restoreFocus:true}));
  /* crossing the breakpoint (rotation, resize): close the drawer and skip the slide */
  const onNavQuery=()=>{
    const root=document.documentElement;
    root.classList.add("no-transition");setSidebar(false);
    requestAnimationFrame(()=>requestAnimationFrame(()=>root.classList.remove("no-transition")));
  };
  if(navQuery.addEventListener)navQuery.addEventListener("change",onNavQuery);else navQuery.addListener(onNavQuery);
  const onMotionQuery=()=>{if(!revealEnabled())registerReveals(currentPage,false);};
  if(motionQuery.addEventListener)motionQuery.addEventListener("change",onMotionQuery);else motionQuery.addListener(onMotionQuery);
  document.getElementById("back-to-overview").addEventListener("click",()=>showPage("overview"));
  document.getElementById("add-question").addEventListener("click",()=>{
    builderQuestions.push(blankQuestion());
    renderBuilderQuestions({enter:builderQuestions.length-1});
    document.querySelector("#question-builder-list .builder-question:last-child")?.scrollIntoView({behavior:scrollBehavior(),block:"center"});
  });
  document.getElementById("exam-title").addEventListener("input",e=>e.target.removeAttribute("aria-invalid"));
  document.getElementById("exam-form").addEventListener("submit",e=>{e.preventDefault();saveBuilder("published");});
  document.getElementById("save-draft").addEventListener("click",()=>saveBuilder("draft"));
  document.getElementById("explore-search").addEventListener("input",renderExplore);
  document.getElementById("explore-subject").addEventListener("change",renderExplore);
  document.getElementById("explore-difficulty").addEventListener("change",renderExplore);
  document.getElementById("my-exam-tabs").addEventListener("click",e=>{
    const b=e.target.closest("button[data-filter]");if(!b||b.dataset.filter===myFilter)return;
    myFilter=b.dataset.filter;document.querySelectorAll("#my-exam-tabs button").forEach(x=>x.classList.toggle("selected",x===b));
    renderMyExams();
    if(!reducedMotion())[...document.getElementById("my-exams-grid").children].slice(0,9).forEach((card,i)=>enter(card,i));
  });
  document.getElementById("exit-exam").addEventListener("click",confirmLeave);
  document.getElementById("clear-answers").addEventListener("click",()=>{activeAnswers={};renderTaking();toast("Responses cleared.");});
  document.getElementById("submit-attempt").addEventListener("click",submitAttempt);
  document.getElementById("result-back").addEventListener("click",()=>showPage("explore"));
  document.getElementById("retake-exam").addEventListener("click",()=>{const id=state.attempts.find(a=>a.id===latestAttemptId)?.examId;if(id)startExam(id);});
  document.getElementById("confirm-cancel").addEventListener("click",closeConfirm);
  document.getElementById("confirm-accept").addEventListener("click",()=>{const fn=pendingConfirm;closeConfirm();if(fn)fn();});
  modal.addEventListener("click",e=>{if(e.target.id==="confirm-modal")closeConfirm();});
  document.addEventListener("keydown",e=>{
    const modalOpen=modal.classList.contains("is-open"),navOpen=sidebar.classList.contains("open");
    if(e.key==="Escape"){
      if(modalOpen)closeConfirm();
      else if(navOpen)setSidebar(false,{restoreFocus:true});
    }
    if(e.key!=="Tab")return;
    if(modalOpen){
      const first=document.getElementById("confirm-cancel"),last=document.getElementById("confirm-accept");
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    } else if(navOpen){
      /* the drawer is modal while open: keep Tab inside the toggle and the nav */
      const items=[toggle,...sidebar.querySelectorAll("a[href],button:not(:disabled)")];
      const first=items[0],last=items[items.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    }
  });
}

function init(){
  document.querySelectorAll(".nav-link").forEach((b,i)=>b.style.setProperty("--i",i));
  wireEvents();persist();renderOverview();renderExplore();renderMyExams();
  registerReveals(currentPage,true);
}
document.addEventListener("DOMContentLoaded",init);
