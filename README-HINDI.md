# राशन टोकन सेवा — सेटअप गाइड (हिंदी)

## 1. यह प्रोजेक्ट क्या करता है?
- ग्राहक राशन कार्ड नंबर, नाम, जन्मतिथि और पासवर्ड से रजिस्टर/लॉगिन कर सकता है।
- SMS OTP नहीं है। Recovery PIN + जन्मतिथि से पासवर्ड रीसेट Edge Function करता है।
- ग्राहक आज का टोकन बुक/कैंसिल कर सकता है।
- कतार Supabase में सेव होती है; Realtime चालू करने पर दूसरे मोबाइल पर अपडेट दिखेंगे।
- एडमिन NEXT कर सकता है और हर ग्राहक को अलग से Completed / Missed / Cancelled कर सकता है।
- एडमिन दुकान का समय, स्लॉट अवधि और दुकान खुली/बंद सेट कर सकता है।

## 2. Supabase प्रोजेक्ट बनाना
1. https://supabase.com पर अकाउंट बनाकर New project चुनें।
2. प्रोजेक्ट का नाम और database password रखें। Region India के पास उपलब्ध विकल्प चुनें।
3. प्रोजेक्ट खुलने पर SQL Editor > New query खोलें।
4. इस पैकेज की `supabase/schema.sql` फाइल का पूरा SQL कॉपी करके Run करें।
5. Project Settings > API से Project URL और anon/public key कॉपी करें।
6. `app.js` में `SUPABASE_URL` और `SUPABASE_ANON_KEY` की जगह ये दोनों मान डालें। **केवल anon/public key डालें। service_role key कभी HTML/JS में न डालें।**

## 3. Authentication सेटिंग
1. Supabase Dashboard > Authentication > Providers > Email खोलें।
2. Email provider enabled रखें।
3. Authentication > Settings में Confirm email को OFF करें, क्योंकि इस डेमो में ईमेल OTP नहीं है और लॉगिन के लिए राशन कार्ड से बना आंतरिक ईमेल उपयोग होता है।
4. यह आंतरिक ईमेल असली ईमेल नहीं है; इसे ग्राहक को ईमेल के रूप में इस्तेमाल नहीं करना है।

## 4. पासवर्ड रिकवरी Edge Function
1. कंप्यूटर पर Supabase CLI और Deno की मदद से इस फोल्डर को deploy करना सबसे आसान है। मोबाइल से deployment कठिन हो सकता है; पहले GitHub Pages वाला frontend लगाया जा सकता है।
2. `supabase/functions/reset-password/index.ts` deploy करें: `supabase functions deploy reset-password`
3. Function secrets सेट करें: `supabase secrets set SUPABASE_URL=तुम्हारा_URL SUPABASE_SERVICE_ROLE_KEY=तुम्हारी_service_role_key`
4. Service role key केवल Supabase Function secrets में रहे; इसे किसी को न भेजें और app.js में न डालें।
5. यदि CLI उपलब्ध नहीं है तो Dashboard > Edge Functions में function बनाकर code paste और deploy करें।

## 5. पहला ग्राहक एडमिन कैसे बनेगा?
1. वेबसाइट पर सामान्य ग्राहक की तरह अपना अकाउंट रजिस्टर करें और लॉगिन करें।
2. Supabase Dashboard > Table Editor > profiles खोलें।
3. अपने राशन कार्ड वाले रिकॉर्ड में `role` को `admin` कर दें। किसी दूसरे ग्राहक को यह अधिकार न दें।
4. बाद में एडमिन लॉगिन करने पर Admin Dashboard दिखेगा।

## 6. Realtime चालू करें
Supabase Dashboard > Database > Replication (या Publications) में `tokens` और `shop_settings` टेबल के लिए Realtime enable करें।

## 7. GitHub Pages पर वेबसाइट डालना
1. GitHub पर नया Public repository बनाएँ, जैसे `ration-token`.
2. `index.html`, `style.css`, `app.js` और `README-HINDI.md` repository में upload करें।
3. Settings > Pages > Deploy from a branch > main > /(root) > Save चुनें।
4. GitHub कुछ मिनट बाद वेबसाइट लिंक देगा।

## 8. जरूरी सुरक्षा और सीमाएँ
- यह शुरुआती कार्यशील आधार (starter project) है; असली राशन वितरण से पहले परीक्षण जरूरी है।
- ग्राहक रजिस्ट्रेशन में DOB और Recovery PIN दोनों रखे हैं। Recovery PIN ग्राहक को सुरक्षित रखना होगा।
- बिना OTP रिकवरी का मतलब है कि यदि कोई व्यक्ति राशन कार्ड नंबर, जन्मतिथि और PIN जान ले तो वह पासवर्ड बदल सकता है। PIN को किसी के साथ साझा न करें।
- SQL में एडमिन के लिए role check है। Admin role केवल Dashboard से विश्वसनीय व्यक्ति को दें।
- Free Plan की quotas/limits होती हैं; free hosting/database हमेशा असीमित या guaranteed permanent नहीं है।
- उत्पादन में डालने से पहले rate limiting, account re-registration workflow, audit logs, duplicate/invalid ration-card checks और local time-zone handling का अतिरिक्त परीक्षण/सुधार कराएँ।
- ग्राहक का नाम और राशन कार्ड जैसी निजी जानकारी सार्वजनिक रूप से साझा न करें।
