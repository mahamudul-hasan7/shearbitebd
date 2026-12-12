# তিন role-এর shared UI system

Donor, NGO ও Rider-এর একই ধরনের screen একই design foundation ব্যবহার করে।
Role অনুযায়ী তথ্য, permission ও কাজের অগ্রাধিকার আলাদা। Navigation, typography,
card, button, form focus, filter, feedback ও motion-এর নিয়ম shared।

## একই থিমে রোল চেনার উপায়

Donor, NGO ও Rider-এর মূল বাটন, সাইডবার, কার্ড, মেনু ও ফোকাসের রং একই।
হেডার ও মোবাইল মেনুতে রোলের নামের পাশে আলাদা আইকন থাকে। Donor-এর জন্য
হাতে হৃদয়, NGO-এর জন্য ভবন ও Rider-এর জন্য সাইকেল দেখা যায়।

| উপাদান | রং |
| --- | --- |
| মূল বাটন | `#047857` |
| Hover | `#065f46` |
| হালকা ব্যাকগ্রাউন্ড | `#e4f7ee` |
| সাইডবার | `#0b342e` |

`src/components/portal/portal-theme.module.css`-এ `--role-*` ভ্যারিয়েবলগুলো
তিন রোলের জন্য একবারই সংজ্ঞায়িত। মূল বাটন ও hover-এর রং
`src/app/globals.css`-এর `--brand-700` ও `--brand-800` থেকে আসে।
`PortalTheme` ও মোবাইল মেনু একই থিম ব্যবহার করে। পাবলিক সাইট ও অ্যাডমিনের
নিজস্ব থিম বহাল থাকে।

## Shared pattern

- **Page frame:** sidebar/header/page gutters এক। ছোট screen-এ drawer ও bottom
  navigation। নতুন/edit form, tracking, receipt, distribution ও mission route-এ
  focused workspace বজায় রাখতে bottom navigation লুকানো হয়।
- **Actions:** `Button`/`ButtonLink`-এর primary action একই সবুজ রং ব্যবহার করে।
  Outline/ghost, focus ring, 44px mobile targets ও reduced-motion একই নিয়মে চলে।
- **Content:** neutral `Card`, shared card headings, metric/work cards ও activity
  disclosure ব্যবহার হয়। Status badge-এর নিজস্ব semantic colour থাকে।
- **Collections:** Donor donations, NGO claims ও Rider history একই
  `CollectionToolbar` ব্যবহার করে। Search/filter-এর নাম, touch height ও selected
  state এক নিয়মে থাকে। Filter-এর অর্থ ও query logic role অনুযায়ী থাকে।
- **Forms:** existing shared input/select/textarea/checkbox থাকে। Focus ring তিন রোলেই সবুজ।
  Invalid field-এর error styling অপরিবর্তিত থাকে।
- **Details, profiles, addresses, settings, notifications ও support:** একই
  `PortalShell`, card ও action system থেকে identity ও shared styling পায়।
- **Dashboard:** Donor/NGO-এর shared metric ও work-card pattern Rider overview-তেও
  ব্যবহৃত হয়। Rider-এর next mission action ও সংরক্ষিত verified delivery হিসাব সামনে
  থাকে। অনির্ধারিত rating/ETA-এর decorative hero metrics সরিয়ে actual records
  দেখানো হয়। বিদ্যমান mission/OTP/SOS controls ও optional information বহাল থাকে।

## Semantic colour ও motion

Success সব role-এ success, warning সব role-এ warning, danger সব role-এ danger।
Role accent-এর জন্য `--brand-*` বা semantic tokens override করা হয় না। Map-এর
pickup/destination marker-এর অর্থও অপরিবর্তিত। Header identity static থাকে।
স্বাভাবিক hover/selection transition ছোট ও পরিমিত। Reduced-motion preference-এ
shared action animation বন্ধ থাকে।

## যাচাই

```sh
npm run db:local:start
npm run build
npm run test:role-ui:browser
npm run test:portals:browser
npm run test:journey:browser
npm run lint
npm run typecheck
node --import tsx --test tests/*.test.ts
npm run test:auth
```

`test:role-ui:browser` তিন role-এর dashboard, collection, form, profile/ID,
address, notification, settings/support ও detail/mission screen বাংলা ও ইংরেজিতে
320/390/1440px-এ পরীক্ষা করে। Dashboard 768px ও 1024px-এও দেখা হয়। Header identity,
primary action colour, contrast, semantic palette, drawer focus, language switching
ও reduced-motion যাচাই হয়। Test data আলাদা random PostgreSQL schema-তে থাকে।
Screenshots ও ফলাফল gitignored `.local-postgres/role-ui/`-এ থাকে। Linux-এ প্রয়োজন
হলে `PLAYWRIGHT_EXECUTABLE_PATH=/usr/bin/chromium` দিন।

একই বণ্টনের খাবারের সংখ্যা তিন রোলেই মেলে কি না এবং রোল পাল্টালে থিমের রং
একই থাকে কি না, সেটাও এই টেস্টে দেখা হয়।

ডেমো অ্যাকাউন্ট বদলাতে ডেস্কটপের ডানদিকের নিচে **রোল বদলান** (Quick Switch)
চাপুন। মোবাইলে নিচের নেভিগেশনের ওপরে বা পাশে ডানদিকের ⇄ আইকনটি চাপুন।
তালিকায় বর্তমান রোলটি থিমের রঙে দেখাবে। তিনটি রোল একসঙ্গে
দেখাতে আলাদা ব্রাউজার প্রোফাইল ব্যবহার করুন। একই প্রোফাইলের ট্যাবে লগইন কুকি শেয়ার হয়।
