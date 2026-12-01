# ShareBite BD — বিশ্ববিদ্যালয়ের project demonstration

এই guide-এ সংরক্ষিত database record দিয়ে তিন account-এর পুরো flow দেখানো হবে।
Admin dashboard থেকে account verification এবং operational report review করা যায়।

Windows-এ শুধু **`run-project.bat`** double-click করুন। এটিই setup, demo data এবং প্রয়োজন হলে build করে presentation server চালায় ও terminal-এ current LAN URL দেখায়। একই folder-এ code/config/environment না বদলালে পরেরবার আগের সফল build ব্যবহার করে। প্রথমবার নতুন ZIP থেকে চালালে dependency install, database setup ও build লাগবে। npm cache থাকলে download কম হতে পারে। বারবার নতুন folder না বানিয়ে একই checkout-এ `git pull` দিয়ে update করলে আগের install ও build cache রাখা যায়। Code edit করে hot reload চাইলে terminal থেকে `run-project.bat --dev` চালান।

## Presentation-এর নমুনা data প্রস্তুত করা

- `run-project.bat` চালালেই Quick demo account-এর সাতটি নমুনা food post ও তিনটি NGO request তৈরি হবে। আলাদা preparation লাগবে না। Terminal-এর `npm run dev` ও `npm run demo`-তেও একই প্রস্তুতি হয়। চাইলে manual preparation হিসেবে `run-project.bat --prepare-demo` / `npm run demo:prepare` ব্যবহার করতে পারবেন।
- সাতটি পোস্টের মধ্যে চারটি বিতরণ সম্পন্ন, একটি খাবার claim করার জন্য available, একটি rider নেওয়ার অপেক্ষায় reserved dispatch, আর একটি pickup-এর অপেক্ষায় assigned। Completed record-এর receipt ও distribution ছবি/পরিসংখ্যান নমুনা; এগুলো বাস্তব বিতরণের প্রমাণ নয়।
- Demo account-এর পাশে এবং সংশ্লিষ্ট food post, request ও mission-এ **DEMO** label থাকবে। শুধু sample photo নির্বাচন করলে কোনো সাধারণ user-এর post demo হয়ে যাবে না। Admin-এর totals-এ demo record থাকলে সেটিও জানানো হবে।
- Startup-এ শুধু মেয়াদ পেরোনো অব্যবহৃত sample post/dispatch-এর সময় নবায়ন হয়। Issued OTP, pickup/delivery progress, completed/cancelled record বা অন্য account-এর কাজ থাকলে সেগুলো বদলায় না।
- `run-project.bat --prepare-demo` আবার চালালে আগের rehearsal progress অক্ষত থাকে। নমুনা পোস্টের সময় পুরোনো হয়ে গেলে বা শুরু থেকে rehearsal করতে চাইলে server বন্ধ করে `run-project.bat --prepare-demo --reset` চালান। Terminal বিকল্প: `npm run demo:reset`। এটি শুধু নির্দিষ্ট সাতটি showcase post ও তিনটি showcase request পুনরায় তৈরি করে, চলমান নমুনা খাবারের সময় বর্তমান সময় অনুযায়ী বসায়। নিজের তৈরি অন্য post/user মুছে যায় না।
- কোনো showcase record অন্য user-এর কাজের সঙ্গে যুক্ত থাকলে, অথবা rider-এর অন্য active mission থাকলে, reset বন্ধ হবে। আগে সেই কাজের অবস্থা পর্যালোচনা করুন। Account ban বা verification reset দিয়ে বদলানো হয় না; প্রয়োজন হলে Admin থেকে ঠিক করুন।
- Demo login: নিচের Quick demo option থেকে Donor, NGO বা Rider বেছে sign in করুন। প্রথমে assigned mission-এর pickup → delivery → distribution দেখান; তারপর available পোস্টে নতুন claim দেখাতে পারবেন। Rider-এর account verified থাকলে profile menu থেকে Duty ON করুন।
- Presentation-এ আগে তৈরি overview দেখান, তারপর একটি নতুন food post live তৈরি করুন। একই browser-এর tab-এ role বদলালে session বদলায়; একসঙ্গে একাধিক role দেখাতে আলাদা browser profile/private session ব্যবহার করুন।

## ভাষা বেছে নেওয়া

হোমপেজ, লগইন বা অ্যাকাউন্টের উপরের `EN / বাংলা` থেকে ভাষা বেছে নিন। পাতা বদলালে
বা আবার লোড করলেও একই ভাষা থাকবে। একই ব্রাউজারের অন্য ট্যাবেও পছন্দ বদলাবে।
বাংলায় সহজ চলতি ভাষা রাখা হয়েছে—যেমন “খাবার খুঁজুন”, “পরের ধাপ”, “সমস্যা জানান”।
নিজের দেওয়া নাম, ঠিকানা, খাবারের বিবরণ বা সমস্যার কথা ভাষা বদলালেও বদলাবে না।
নিচের নির্দেশনার বাটনগুলোও আপনার বেছে নেওয়া ভাষায় দেখা যাবে।

## ১. প্রস্তুতি

1. Terminal-এ project directory থেকে `npm run db:local:status` চালান। প্রয়োজন হলে
   `npm run db:local:start` দিন। কাজ করার সময় `npm run dev` ব্যবহার করুন।
   ক্লাসে বা মোবাইলে ডেমো দেখানোর আগে dev server বন্ধ করে `npm run build`, তারপর
   `npm run demo` দিন। এতে পেজ খোলার সময় আবার compile করতে হবে না। কোড বদলালে
   ডেমো server বন্ধ করে আবার build করতে হবে। App: http://localhost:3000।
   বাংলা–ইংরেজির ফন্ট প্রজেক্টেই আছে; ফন্ট দেখাতে Google-এর সংযোগ লাগে না।
2. Donor, NGO ও volunteer-এর জন্য আলাদা browser profile/private session ব্যবহার করুন।
   একই browser-এর সাধারণ tab-গুলো একই login cookie ব্যবহার করে।
3. নিজের তিনটি account register করুন বা বিদ্যমান account ব্যবহার করুন। Guide কোনো
   account-এর password প্রকাশ করে না। Owner-এর নির্দেশে password hashing এখনও স্থগিত।
4. অ্যাডমিন account দিয়ে `/login` থেকে ঢুকে **Verification Requests** পাতায় নতুন account যাচাই করুন।
   Local admin-এর username `admin` এবং password `admin123`।
   বিস্তারিত [অ্যাডমিন গাইডে](ADMIN_GUIDE_BN.md) আছে। NGO ও volunteer register করার পর DEMO / SAMPLE লেখা PDF বা ছবি জমা দিন।
   Admin-এর Verification Requests থেকে ফাইল preview করে approve/reject করুন।
   Account approval কোনো food safety certificate নয়।

খাবার খোঁজা, filter, map ও claim confirmation দেখানোর জন্য
[NGO discovery নির্দেশনা](NGO_DISCOVERY_BN.md) অনুসরণ করুন।

তিন account-এর pickup, delivery ও distribution demo-র জন্য
[Rescue coordination নির্দেশনা](RESCUE_COORDINATION_BN.md) দেখুন।

## ২. Location ও খাবার প্রকাশ — donor

ক্যাম্পাস লাঞ্চের নমুনা পোস্ট দেখাতে Donor দিয়ে লগইন করে একই সার্ভারে
`/donor/donations/new?demo=campus-lunch` খুলুন। এতে ২০ বক্স সবজি খিচুড়ি,
একটি নমুনা ছবি ও ক্যাফেটেরিয়া কাউন্টারের নির্দেশনা পাবেন। নিজের সংরক্ষিত
ঠিকানা, সময় ও ঘোষণাগুলো দেখে Publish চাপুন। এই ডেমোর খসড়া আলাদা করে সেভ হয়।

1. `/donor/addresses` থেকে ঠিকানার `Set location pin` খুলুন। Map-এ click/drag,
   device location, অথবা latitude/longitude দিয়ে `Apply coordinates` করুন। এরপর save।
2. `/donor/donations/new` থেকে খাবারের নাম, category, quantity, preparation time,
   pickup window ও deadline দিন। Demo চলাকালে deadline অতিক্রম হবে না এমন সময় দিন।
3. বাস্তবে যে খাবার দেখাচ্ছেন তার ছবি দিন। ছবি না দিলে neutral “Photo not provided”
   দেখাবে। বিকল্প হিসেবে Packed meals বা Meal trays sample বেছে নিতে পারেন;
   সেটি “Sample image · উদাহরণ ছবি” label-সহ দেখাবে। নিজের ছবি upload করলে sample
   selection সরে যাবে। Sample ছবি actual upload/evidence হিসেবে গণনা হবে না।
   Form-এর পরিবর্তন browser session-এর account-scoped draft-এ auto-save হয়।
4. নিজের saved pickup address ও contact বেছে declaration পড়ে publish করুন।
5. Donation detail reload করুন। একই ID, ছবি ও তথ্য থাকছে দেখান।

## ৩. Request ও claim — NGO

1. `/ngo/addresses` থেকে delivery pin save করে প্রয়োজনীয় ঠিকানাকে primary করুন।
2. `/ngo/discover/map`-এ donor-এর আনুমানিক location দেখান। ৫ কিমি filter ব্যবহার
   করতে NGO primary address এবং donation—দুটিরই pin থাকতে হবে। `All` দিলে missing
   distance-এর donation-ও তালিকায় থাকবে। Distance হলো আনুমানিক সরাসরি দূরত্ব।
3. সম্পূর্ণ request flow দেখাতে `/ngo/requests/new` থেকে প্রয়োজন, meal count,
   compatible category/diet, deadline ও saved delivery address দিয়ে publish করুন।
4. Request details-এর suitable donations থেকে compatible খাবার reserve করুন।
   Allergen restriction থাকলে declaration দেখে acknowledgement দিন।
5. বিকল্পভাবে discovery থেকে direct claim করা যায়। Request fulfillment দেখাতে
   request-এর সাথে linked claim ব্যবহার করুন।
6. Claim-এর পরে exact pickup address/contact/pin খুলেছে দেখান। শুধু reserve করায়
   request fulfilled হয় না—এটি distribution-এর পরে হিসাব হবে।

## ৪. Pickup ও delivery — তিন account

1. Volunteer `/volunteer/dispatches` পাতার ওপরে `ডিউটি অন/অফ` সুইচ থেকে ডিউটি
   ON করবেন। নতুন অ্যাকাউন্ট শুরুতে OFF থাকে; অ্যাকাউন্ট যাচাই শেষ হলে ON করা যায়।
   তারপর সঠিক mission-এ `Accept mission` চাপবেন। অন্য active mission থাকলে আগে
   সেটি শেষ করতে হবে। OFF অবস্থায় তালিকা দেখা যাবে, নতুন মিশন নেওয়া যাবে না।
2. Assigned mission-এ saved pickup/delivery pin ও navigation link দেখান।
3. Donor donation detail-এ `Generate QR and code` চাপুন। একটি আসল QR ও ছয় অঙ্কের
   বিকল্প কোড দেখাবে। QR ছবি রাখতে চাইলে `Save QR image` চাপুন।
4. Rider pickup-এ পৌঁছে `Scan handover QR` খুলবেন। ক্যামেরা দিয়ে স্ক্যান করুন অথবা
   `Choose QR image` থেকে QR-এর PNG/JPG/WebP ছবি দিন। সঠিক মিশন ও pickup ধাপের
   QR বাছাই হলে আলাদা করে `Confirm pickup` চাপুন। শুধু স্ক্যান করলে status বদলায় না।
5. NGO claim detail-এ delivery QR তৈরি করবেন। Rider খাবার পৌঁছে সেটি স্ক্যান করে
   `Confirm delivery` চাপবেন। Pickup-এর QR delivery-তে কাজ করবে না।
6. স্ক্যান সম্ভব না হলে `Use six-digit code instead` দিয়ে OTP ব্যবহার করুন। QR বা OTP—
   যেকোনো একটি সফল হলে একই handover সম্পন্ন হয়; অন্যটি বা আগের QR পুনরায় চলবে না।
7. QR ও OTP খাবারের deadline-এর মধ্যে সর্বোচ্চ ১০ মিনিট কাজ করে। ভুল credential-এ
   মোট পাঁচটি চেষ্টা পাওয়া যায়। Replacement-এর আগে এক মিনিটের cooldown আছে;
   নতুন QR/কোড তৈরি হলে আগের দুটিই বাতিল হবে। Database-এ secret-এর hash এবং
   handover-এ ব্যবহৃত QR/OTP method সংরক্ষিত হয়।

অন্য device-এ `http://192.168...` দিয়ে খুললে browser ক্যামেরা বন্ধ রাখতে পারে। সেক্ষেত্রে
QR ছবি বেছে স্ক্যান করুন বা OTP ব্যবহার করুন। সরাসরি camera scan-এর জন্য HTTPS
বা একই কম্পিউটারের localhost প্রয়োজন। QR ছবি scanner-এ স্থানীয়ভাবেই পড়া হয়।


ডিউটি OFF করলেও চলমান মিশন বাতিল হবে না—পিকআপ ও ডেলিভারি শেষ করা যাবে।
পাতা reload করলে বা আবার login করলেও সেভ করা ON/OFF অবস্থা থাকবে। ডিউটির সুইচটি
এখন পাতার ওপরের এক জায়গায়; নিচে আলাদা ভাসমান ডিউটি বার নেই।

## ৫. Receipt, distribution ও impact — NGO

1. Claim থেকে `Record delivery receipt` খুলে পাওয়া quantity, condition ও ছবি দিন।
2. `Record distribution` থেকে actual people/meals, সময়, consent ও ঠিকানা দিন।
   Request-linked rescue হলে request-এর ঘোষিত ঠিকানা ব্যবহার করুন।
3. Submit ও reload করে record দেখান। Request-এর fulfilled meals actual distribution
   থেকে বাড়বে; donor/NGO impact এবং volunteer history-তেও সংরক্ষিত তথ্য দেখাবে।
4. Volunteer delivery handover count এবং NGO distributed meal count আলাদা। NGO
   distribution দেওয়ার আগে delivered quantity-কে বিতরণকৃত meal হিসেবে ধরা হবে না।

## ৬. আলাদাভাবে error handling দেখানো

- Donor/NGO/assigned volunteer rescue details থেকে issue report ও বাস্তব evidence
  দিতে পারেন। চলমান rescue-এ report দিলে progression থামে; operator review ছাড়া
  resume হয় না। Happy-path demo শেষ করে আলাদা rescue-এ এটি দেখানো সহজ।
- ভুল account থেকে অন্যের record খোলা, ভুল OTP বা duplicate claim server reject করে।
- Notification page-এ actual notification/read status দেখান। Network failure-এ error
  দেখাবে; request ব্যর্থ হলে মিথ্যা “read/saved” success দেখাবে না।
- Device GPS-এর জন্য permission ও HTTPS/localhost দরকার। Mobile LAN URL-এ manual
  pin/coordinates ব্যবহার করুন। Map tiles ও Google Maps-এর জন্য internet প্রয়োজন।

## কী দাবি করবেন

Database persistence, role/ownership checks, food request matching, coordinate
snapshots, transactional claims, OTP handovers, real photo uploads, incident holds,
receipt/distribution এবং actual meal records কাজ করে।

Food safety testing, temperature sensors, live volunteer GPS, measured road ETA,
government certificates, university credits, SMS/push/email delivery, team invitations,
support ticket inbox ও password reset এখনও যুক্ত হয়নি। Public
planning calculator উদাহরণভিত্তিক; account-এর actual impact নয়।

## Automatic checks

```powershell
npm run lint
npm run typecheck
npm run build
npm run test:auth
npm run test:photos:browser
npm run test:incidents:browser
npm run test:requests:browser
npm run test:maps:browser
npm run test:cleanup:browser
npm run test:samples:browser
```

Browser commands Windows-এ installed Microsoft Edge ব্যবহার করে। Test data আলাদা
random PostgreSQL schema-তে থাকে; মূল account/donation record পরিবর্তন করে না।
Screenshots gitignored `.local-postgres/`-এর সংশ্লিষ্ট `*-browser` directory-তে পাওয়া যাবে।

Admin-এর নতুন **Verification Requests** এবং **All Users** দিয়ে আলাদা কাজ করুন।
Ban/Unban/Delete ও history সংরক্ষণের নিয়ম: [ইউজার নিয়ন্ত্রণ](ADMIN_USER_CONTROLS_BN.md)।
