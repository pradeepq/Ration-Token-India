import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

/* STEP 1: Supabase Project Settings > API से URL और anon/public key डालें */
const SUPABASE_URL = "PASTE_YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "PASTE_YOUR_SUPABASE_ANON_PUBLIC_KEY";
const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const $ = id => document.getElementById(id);
let profile = null, isAdmin = false, settings = null, channel = null;
const today = () => new Date().toLocaleDateString("en-CA");
function msg(t){$("message").textContent=t;$("message").style.display="block";setTimeout(()=>$("message").style.display="none",4500)}
function syntheticEmail(card){return "rc-"+card.replace(/[^a-zA-Z0-9]/g,"").toLowerCase()+"@login.ration.invalid"}
function showTab(tab){["loginForm","registerForm","forgotForm"].forEach(x=>$(x).hidden=x!==tab);["loginTab","registerTab","forgotTab"].forEach(x=>$(x).classList.toggle("active",x===tab.replace("Form","Tab")))}
$("loginTab").onclick=()=>showTab("loginForm");$("registerTab").onclick=()=>showTab("registerForm");$("forgotTab").onclick=()=>showTab("forgotForm");
async function invoke(name,body){const {data,error}=await supabase.functions.invoke(name,{body});if(error)throw error;return data}
$("registerForm").onsubmit=async e=>{e.preventDefault();try{
 const card=$("regCard").value.trim(),pw=$("regPassword").value;
 if(pw!==$("regPassword2").value)throw Error("दोनों पासवर्ड एक जैसे नहीं हैं");
 const pin=String(Math.floor(10000000+Math.random()*90000000));
 const {data,error}=await supabase.auth.signUp({email:syntheticEmail(card),password:pw,options:{data:{ration_card:card}}});
 if(error)throw error;
 if(!data.user)throw Error("रजिस्ट्रेशन पूरा नहीं हुआ");
 const {error:pe}=await supabase.from("profiles").insert({id:data.user.id,ration_card:card,full_name:$("regName").value.trim(),dob:$("regDob").value,mobile:$("regMobile").value.trim()||null,recovery_pin_hash:await hash(pin)});
 if(pe)throw pe;
 alert("आपका Recovery PIN है: "+pin+"\nइसे कागज पर लिखकर सुरक्षित रखें। यह दोबारा नहीं दिखेगा।");
 msg("रजिस्ट्रेशन सफल। अब लॉगिन करें।");await supabase.auth.signOut();showTab("loginForm");
 }catch(err){msg("रजिस्ट्रेशन नहीं हुआ: "+err.message)}};
async function hash(s){const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}
$("loginForm").onsubmit=async e=>{e.preventDefault();try{const card=$("loginCard").value.trim();const {error}=await supabase.auth.signInWithPassword({email:syntheticEmail(card),password:$("loginPassword").value});if(error)throw error;await loadApp()}catch(err){msg("लॉगिन नहीं हुआ: "+err.message)}};
$("forgotForm").onsubmit=async e=>{e.preventDefault();try{await invoke("reset-password",{ration_card:$("forgotCard").value.trim(),dob:$("forgotDob").value,recovery_pin:$("forgotPin").value.trim(),new_password:$("forgotNew").value});msg("पासवर्ड सफलतापूर्वक बदल गया। अब लॉगिन करें।");showTab("loginForm");}catch(err){msg("जानकारी सही नहीं है या रीसेट नहीं हो सका। दुकान के एडमिन से संपर्क करें।")}};
async function loadApp(){const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data,error}=await supabase.from("profiles").select("*").eq("id",user.id).single();if(error)throw error;profile=data;isAdmin=data.role==="admin";$("authView").hidden=true;$("appView").hidden=false;$("welcome").textContent="नमस्ते, "+data.full_name;$("cardLabel").textContent="राशन कार्ड: "+data.ration_card;$("customerPanel").hidden=isAdmin;$("adminPanel").hidden=!isAdmin;await refresh();if(channel)await supabase.removeChannel(channel);channel=supabase.channel("public-queue").on("postgres_changes",{event:"*",schema:"public",table:"tokens"},refresh).on("postgres_changes",{event:"*",schema:"public",table:"shop_settings"},refresh).subscribe()}
async function refresh(){const {data:s}=await supabase.from("shop_settings").select("*").eq("id",1).maybeSingle();settings=s;if(s){$("shopBadge").textContent=s.is_open?"दुकान चालू":"दुकान बंद";$("shopBadge").classList.toggle("closed",!s.is_open);$("shopHours").textContent=`दुकान का समय: ${s.open_time} से ${s.close_time} | स्लॉट: ${s.slot_minutes} मिनट`;$("openTime").value=s.open_time;$("closeTime").value=s.close_time;$("slotMinutes").value=String(s.slot_minutes);$("toggleShop").textContent=s.is_open?"दुकान बंद करें":"दुकान चालू करें"}
 const {data:rows=[]}=await supabase.from("tokens").select("id,customer_id,token_no,status,created_at,profiles(full_name,ration_card)").eq("token_date",today()).order("token_no");
 const waiting=rows.filter(r=>r.status==="waiting");
 if(!isAdmin){const mine=rows.find(r=>r.customer_id===profile.id);$("todayCount").textContent=rows.length;$("myToken").textContent=mine?mine.token_no:"—";$("aheadCount").textContent=mine&&mine.status==="waiting"?waiting.filter(r=>r.token_no<mine.token_no).length:"—";$("myStatus").textContent=mine?`आपका स्टेटस: ${statusHi(mine.status)}`:"आज आपने टोकन नहीं लिया है।";$("bookBtn").hidden=!!mine||!s?.is_open;$("cancelBtn").hidden=!mine||mine.status!=="waiting";$("queueList").innerHTML=rows.map(rowHtml).join("")||"आज अभी कोई टोकन नहीं है।"}
 else{$("adminTotal").textContent=rows.length;$("adminWaiting").textContent=waiting.length;const current=rows.find(r=>r.status==="called");$("currentCustomer").textContent=current?`${current.token_no} • ${current.profiles?.full_name||"ग्राहक"}`:"कोई नहीं";$("adminQueue").innerHTML=rows.map(r=>rowHtml(r,true)).join("")||"आज कोई टोकन नहीं है।"}}
function statusHi(s){return ({waiting:"कतार में",called:"बुलाया गया",completed:"राशन मिल गया",missed:"अनुपस्थित",cancelled:"कैंसिल"})[s]||s}
function rowHtml(r,admin=false){return `<div class="queue-item"><div><b>टोकन ${r.token_no} • ${esc(r.profiles?.full_name||"")}</b><small>${statusHi(r.status)} ${r.profiles?.ration_card?"• "+esc(r.profiles.ration_card):""}</small></div>${admin?`<span><button data-status="completed" data-id="${r.id}">मिल गया</button><button data-status="missed" data-id="${r.id}">नहीं आया</button><button data-status="cancelled" data-id="${r.id}">कैंसिल</button></span>`:""}</div>`}
function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
$("bookBtn").onclick=async()=>{try{const {data,error}=await supabase.rpc("book_token");if(error)throw error;msg("टोकन बुक हो गया: "+data.token_no);await refresh()}catch(e){msg(e.message)}};
$("cancelBtn").onclick=async()=>{if(!confirm("क्या टोकन कैंसिल करना है? दोबारा बुक करने पर नया नंबर मिलेगा।"))return;try{const {error}=await supabase.rpc("cancel_my_token");if(error)throw error;msg("टोकन कैंसिल हो गया");await refresh()}catch(e){msg(e.message)}};
$("nextBtn").onclick=async()=>{try{const {data,error}=await supabase.rpc("call_next_token");if(error)throw error;msg(data?.message||"अगला ग्राहक बुलाया गया");await refresh()}catch(e){msg(e.message)}};
$("adminQueue").onclick=async e=>{const b=e.target.closest("button[data-status]");if(!b)return;try{const {error}=await supabase.rpc("admin_set_token_status",{p_token_id:b.dataset.id,p_status:b.dataset.status});if(error)throw error;await refresh()}catch(err){msg(err.message)}};
$("saveSettings").onclick=async()=>{try{const {error}=await supabase.rpc("admin_update_settings",{p_open:$("openTime").value,p_close:$("closeTime").value,p_slot:Number($("slotMinutes").value)});if(error)throw error;msg("सेटिंग सेव हो गई");await refresh()}catch(e){msg(e.message)}};
$("toggleShop").onclick=async()=>{try{const {error}=await supabase.rpc("admin_toggle_shop");if(error)throw error;await refresh()}catch(e){msg(e.message)}};
$("changePasswordForm").onsubmit=async e=>{e.preventDefault();try{const {error}=await supabase.auth.updateUser({password:$("newPassword").value});if(error)throw error;msg("पासवर्ड बदल गया");$("changePasswordForm").reset()}catch(err){msg(err.message)}};
$("logoutBtn").onclick=async()=>{await supabase.auth.signOut();location.reload()};
supabase.auth.onAuthStateChange(async(event)=>{if(event==="SIGNED_IN"&&$("appView").hidden){try{await loadApp()}catch(e){msg(e.message)}}});
if(SUPABASE_URL.startsWith("https://")&&!SUPABASE_ANON_KEY.startsWith("PASTE")){supabase.auth.getSession().then(({data})=>{if(data.session)loadApp().catch(e=>msg(e.message))})}else msg("पहले app.js में Supabase URL और anon key डालें।");