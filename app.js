"use strict";
// Optional server: set to the HTTPS Cloudflare Worker origin after publishing it.
// The unconfigured site safely sends requests to the salon, not confirmed bookings.
const BACKEND_ORIGIN = "";
const DEFAULT_SERVICES = ["قژبڕین", "ڕێکخستنی ڕیش", "قژبڕین و ڕێکخستنی ڕیش"];
const byId = id => document.getElementById(id);
const salonNumber = "9647700526746";
const validDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && !isNaN(+new Date(value+"T12:00:00Z")) && new Date(value+"T12:00:00Z").toISOString().slice(0,10) === value;
const friday = value => validDate(value) && new Date(value+"T12:00:00Z").getUTCDay() === 5;
const tomorrow = (now=Date.now()) => new Date(now + 27*3600000).toISOString().slice(0,10);
const validTime = time => /^\d{2}:[0-5]\d$/.test(time) && ((time >= "10:00" && time < "12:00") || (time >= "14:00" && time < "23:00"));
let services = [...DEFAULT_SERVICES], holidays = [], online = false, pending = false;
const info = (message) => { byId("bookingStatus").textContent = message; };
const renderServices = () => {
  const select = byId("serviceSelect"), old = select.value;
  select.replaceChildren(new Option("هەڵبژاردنی خزمەتگوزاری", ""), ...services.map(name => new Option(name,name)));
  if(services.includes(old)) select.value=old;
  byId("userServicesGrid").replaceChildren(...services.map(name => {
    const el = document.createElement("div"); el.className="service-item"; el.textContent=name; return el;
  }));
};
function checkHoliday(){
  const date = byId("bookDate").value, notice=byId("holidayNotice");
  notice.textContent = friday(date) ? "ڕۆژی هەینی پشومانە" : "لەم بەروارەدا پشووە 🚩";
  notice.style.display = friday(date)||holidays.includes(date) ? "block":"none";
}
function checkTime(){
  const time=byId("bookTime").value;
  byId("timeNotice").style.display=time&&!validTime(time)?"block":"none";
}
async function api(path,data){
  const r=await fetch(BACKEND_ORIGIN+"/api/"+path,{method:data?"POST":"GET",headers:data?{"Content-Type":"application/json"}:undefined,body:data?JSON.stringify(data):undefined,cache:"no-store",signal:AbortSignal.timeout(8000)});
  const result=await r.json();
  if(!r.ok) throw new Error(result.error||"کێشەی پەیوەندی");
  return result;
}
async function refresh(){
  renderServices();
  if(BACKEND_ORIGIN){
    byId("adminLink").href=BACKEND_ORIGIN+"/"; byId("adminLink").hidden=false;
    try {
      const state=await api("state");
      if(!Array.isArray(state.services)||!Array.isArray(state.holidays)) throw new Error("Invalid response");
      services=state.services.filter(x=>typeof x==="string"); holidays=state.holidays.filter(validDate);
      online=true; renderServices(); checkHoliday(); info("کاتەکەت هەڵبژێرە و حجز بکە.");
      return;
    } catch { online=false; }
  }
  info("داواکارییەکەت بنێرە. حجز تەنها دوای پشتڕاستکردنەوە لەلایەن Farhang Cutz دڵنیایە.");
}
function getRequest(){
  const name=byId("userName").value.trim(), phone=byId("userPhone").value.trim();
  const service=byId("serviceSelect").value, date=byId("bookDate").value, time=byId("bookTime").value;
  if(!name||!services.includes(service)||!validDate(date)||!time) throw new Error("تکایە ناو، خزمەتگوزاری، بەروار و کات پڕ بکەرەوە.");
  if(date<tomorrow()) throw new Error("حجز دەبێت لانیکەم ڕۆژێک پێشتر بێت.");
  if(friday(date)||holidays.includes(date)) throw new Error("ببورە، ئەم ڕۆژە پشووە.");
  if(!validTime(time)) throw new Error("ببورە، ئەم کاتە لە دەرەوەی کاتی کارکردنە.");
  return {name,phone,service,date,time};
}
const requestText = (b,confirmed) => [confirmed?"*حجزی نوێ*":"*داواکاری حجز*", "ناو: "+b.name, ...(b.phone?["ژمارە: "+b.phone]:[]), "خزمەتگوزاری: "+b.service, "بەروار: "+b.date, "کات: "+b.time, ...(!confirmed?["تکایە حجزەکەم پشتڕاست بکەرەوە."]:[])].join("\n");
function toggleButtons(disabled){for(const id of ["sendWA","sendVB","copyRequest"])byId(id).disabled=disabled;}
async function send(platform){
  if(pending)return;
  try{
    const b=getRequest(); pending=true; toggleButtons(true);
    // Copying only makes a request draft, and never reserves an appointment.
    let confirmed=false;
    if(online&&platform!=="COPY"){
      await api("book",{name:b.name,service:b.service,date:b.date,time:b.time}); confirmed=true;
    }
    const message=requestText(b,confirmed);
    if(platform==="COPY"){ await navigator.clipboard.writeText(message); info("داواکارییەکە کۆپی کرا. بینێرە بۆ Farhang Cutz."); }
    else if(platform==="WA"){ info(confirmed?"حجزەکە تۆمار کرا؛ نامەکە بنێرە.":"نامەکە بنێرە تا حجزەکەت پشتڕاست بکرێتەوە."); location.href="https://wa.me/"+salonNumber+"?text="+encodeURIComponent(message); }
    else {
      // Viber clients may not support pre-filled messages, so copy first where possible.
      try{ await navigator.clipboard.writeText(message); info("دەقی داواکارییەکە کۆپی کرا. لە ڤایبەر دایبنێ."); }catch{info("ئەگەر دەقی داواکاری دەرنەکەوت، بگەڕێوە و کۆپی بکە.");}
      location.href="viber://chat?number="+salonNumber+"&text="+encodeURIComponent(message);
    }
  } catch(e){info(e.message||"کێشەیەک ڕوویدا؛ دووبارە هەوڵ بدەوە.");}
  finally{pending=false;toggleButtons(false);}
}
byId("bookDate").min=tomorrow();
byId("bookDate").addEventListener("change",checkHoliday);
byId("bookTime").addEventListener("change",checkTime);
byId("sendWA").addEventListener("click",()=>send("WA"));
byId("sendVB").addEventListener("click",()=>send("VB"));
byId("copyRequest").addEventListener("click",()=>send("COPY"));
refresh();
const canvas=byId("star-canvas"),ctx=canvas.getContext("2d");
if(ctx&&!matchMedia("(prefers-reduced-motion: reduce)").matches){
  const resize=()=>{canvas.width=innerWidth;canvas.height=innerHeight;};
  addEventListener("resize",resize);resize();
  const stars=Array.from({length:85},()=>({x:Math.random(),y:Math.random(),s:Math.random()*1.6,sp:Math.random()*.00045}));
  let last=0;
  function animate(t){
    if(t-last>=32&&!document.hidden){
      last=t;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle="rgba(255,255,255,.7)";
      for(const s of stars){s.y=(s.y-s.sp+1)%1;ctx.beginPath();ctx.arc(s.x*canvas.width,s.y*canvas.height,s.s,0,Math.PI*2);ctx.fill();}
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);
}
