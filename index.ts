// Supabase Edge Function: password reset without SMS/email OTP.
// Deploy with: supabase functions deploy reset-password
// Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY as function secrets (never in browser).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
Deno.serve(async req => {
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 try {
  const {ration_card,dob,recovery_pin,new_password}=await req.json();
  if(!ration_card||!dob||!recovery_pin||!new_password||new_password.length<8) throw new Error("अमान्य जानकारी");
  const admin=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const {data:p,error}=await admin.from("profiles").select("id,dob,recovery_pin_hash,active").eq("ration_card",ration_card).single();
  if(error||!p||!p.active||p.dob!==dob) throw new Error("पहचान सत्यापित नहीं हुई");
  const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(recovery_pin));
  const hash=[...new Uint8Array(bytes)].map(x=>x.toString(16).padStart(2,"0")).join("");
  if(hash!==p.recovery_pin_hash) throw new Error("पहचान सत्यापित नहीं हुई");
  const {error:updateError}=await admin.auth.admin.updateUserById(p.id,{password:new_password});
  if(updateError) throw updateError;
  return new Response(JSON.stringify({ok:true}),{headers:{...cors,"Content-Type":"application/json"}});
 } catch(e) { return new Response(JSON.stringify({error:"रीसेट नहीं हो सका"}),{status:400,headers:{...cors,"Content-Type":"application/json"}}); }
});