"use client";

import { GlideTabs } from "@/components/motion/glide-tabs";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowUpCircle,
  Bike,
  Building2,
  ChevronDown,
  CircleCheckBig,
  CirclePlay,
  ClipboardCheck,
  CookingPot,
  HandHeart,
  HeartHandshake,
  MapPin,
  MessagesSquare,
  Minus,
  PackageCheck,
  Plus,
  QrCode,
  Quote,
  Route,
  ScanLine,
  ShieldCheck,
  Timer,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import { useLanguage } from "@/lib/i18n/language-context";
import { useMockAuth, getRoleLandingRoute } from "@/features/auth/mock-auth";
import { ROUTES } from "@/lib/routes";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LanguageSwitch } from "@/components/ui/language-switch";

import { useUiText } from "@/lib/i18n/use-ui-text";
import photos from "./hero-photos.json";
import layout from "./home-layout.module.css";
import "./landing-sections.css";

function Bubble({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <i aria-hidden="true">
      <Icon size={22} />
    </i>
  );
}
function Heading({
  tag,
  children,
  copy,
}: {
  tag: string;
  children: ReactNode;
  copy?: string;
}) {
  return (
    <div className="heading">
      <small>{tag}</small>
      <h2>{children}</h2>
      {copy && <p>{copy}</p>}
    </div>
  );
}
function Photo({ index }: { index: number }) {
  const tx = useUiText();
  return (
    <Image
      key={index}
      src={photos[index].src}
      alt={tx(photos[index].alt)}
      width={800}
      height={560}
      sizes="(max-width:767px) 95vw, 620px"
    />
  );
}

function Journey({ bn }: { bn: boolean }) {
  const [step, setStep] = useState(2);
  const steps = [
    [
      Utensils,
      bn ? "খাবার পোস্ট করুন" : "Post safe extra food",
      bn
        ? "পরিমাণ, ঠিকানা আর পিকআপের সময় দিন।"
        : "Add the quantity, address and pickup window.",
      bn ? "খাবার প্রস্তুত" : "Meals ready",
    ],
    [
      Building2,
      bn ? "এনজিও খাবার বুক করে" : "An NGO reserves the food",
      bn
        ? "যাচাইকৃত এনজিও সংগ্রহের ব্যবস্থা করে।"
        : "A verified NGO arranges collection.",
      bn ? "সংগ্রহের প্রস্তুতি" : "Collection arranged",
    ],
    [
      Bike,
      bn ? "রাইডার খাবার পৌঁছে দেন" : "A rider delivers the food",
      bn
        ? "কিউআর বা কোড দিয়ে দুই প্রান্তে হস্তান্তর নিশ্চিত হয়।"
        : "Pickup and delivery each have their own QR or code.",
      bn ? "পথে আছেন রাইডার" : "Rider on the way",
    ],
    [
      HeartHandshake,
      bn ? "বিতরণের হিসাব দেখুন" : "See the distribution record",
      bn
        ? "এনজিও জানায় কতজন খাবার পেয়েছেন।"
        : "The NGO records how many people received meals.",
      bn ? "খাবার বিতরণ" : "Meals distributed",
    ],
  ] as const;
  const Icon = steps[step][0];
  return (
    <>
      <Heading tag={bn ? "কাজের ধাপ" : "How it works"}>
        {bn ? "এক পোস্ট থেকে " : "From one post to "}
        <em>{bn ? "একবেলা খাবার" : "a shared meal"}</em>
      </Heading>
      <div className="split">
        <GlideTabs tone="paper" className="steps">
          {steps.map(([icon, title, copy], i) => (
            <button
              className={step === i ? "step active" : "step"}
              key={i}
              aria-pressed={step === i}
              onClick={() => setStep(i)}
            >
              <Bubble icon={icon} />
              <span>
                <b>{title}</b>
                <span>{copy}</span>
              </span>
              {step === i && <ArrowRight size={18} />}
            </button>
          ))}
        </GlideTabs>
        <div className="feature">
          <Photo index={step + 1} />
          <div className="caption" aria-live="polite">
            <Icon />
            <b>{steps[step][3]}</b>
            <span>
              {bn
                ? ["০১", "০২", "০৩", "০৪"][step] + " / ০৪"
                : "0" + (step + 1) + " / 04"}
            </span>
          </div>
        </div>
      </div>
    </>
  );
}

type Video = (target: HTMLButtonElement) => void;
function Showcase({ bn, onVideo }: { bn: boolean; onVideo: Video }) {
  const [tab, setTab] = useState(0);
  const previews = [
    [
      Route,
      "যাত্রার অগ্রগতি",
      "Rescue progress",
      "রাইডার দায়িত্ব নিয়েছেন",
      "Rider assigned",
      "পরবর্তী ধাপ · খাবার সংগ্রহ",
      "Next step · Pickup",
    ],
    [
      MapPin,
      "লাইভ লোকেশন",
      "Live location",
      "রাইডার পথে আছেন",
      "On the way",
      "লোকেশন শেয়ার চালু থাকলে দেখা যায়",
      "Visible while sharing is on",
    ],
    [
      Timer,
      "পিকআপের সময়",
      "Pickup deadline",
      "সংগ্রহের সময় বাকি",
      "Pickup time left",
      "সময়সীমার আগে সংগ্রহ করুন",
      "Collect before the deadline",
    ],
    [
      QrCode,
      "কিউআর যাচাই",
      "QR verification",
      "হস্তান্তর যাচাই",
      "Verify handover",
      "কিউআর বা ছয় অঙ্কের কোড",
      "Use a QR or six-digit code",
    ],
    [
      ClipboardCheck,
      "বিতরণ রিপোর্ট",
      "Distribution report",
      "বিতরণ সম্পন্ন",
      "Distribution recorded",
      "এনজিওর দেওয়া হিসাব",
      "Reported by the NGO",
    ],
  ] as const;
  const [Icon, , , titleBn, titleEn, detailBn, detailEn] = previews[tab];
  return (
    <div className="split">
      <div className="device">
        <div className="phone" aria-hidden="true">
          <div className="phoneHead">
            <b>
              ShareBite <em>BD</em>
            </b>
            <small>{bn ? "ডেমো" : "Demo"}</small>
          </div>
          <h3>{previews[tab][bn ? 1 : 2]}</h3>
          <div className="meal">
            <Photo index={1} />
            <b>
              {bn ? "ভাত, ডাল ও সবজি" : "Rice, lentils & vegetables"}
              <span>{bn ? "২০ জন · বাড্ডা" : "20 meals · Badda"}</span>
            </b>
          </div>
          <div className="screen" key={tab}>
            {tab === 0 ? (
              <>
                <b>{bn ? "খাবার নিতে যাচ্ছেন" : "Heading to pickup"}</b>
                <div className="road">
                  <Bike size={32} />
                </div>
                <div className="rail">
                  {[
                    Utensils,
                    HandHeart,
                    Bike,
                    PackageCheck,
                    Building2,
                    HeartHandshake,
                  ].map((Mark, i) => (
                    <Mark key={i} size={19} />
                  ))}
                </div>
              </>
            ) : tab === 1 ? (
              <div className="mapDemo">
                <MapPin />
                <Bike />
                <Building2 />
              </div>
            ) : tab === 2 ? (
              <>
                <Timer size={40} />
                <strong>00:29:40</strong>
                <progress value={95} max={100} />
              </>
            ) : tab === 3 ? (
              <>
                <QrCode size={82} />
                <b>• • • • • •</b>
              </>
            ) : (
              <>
                <CircleCheckBig size={48} />
                <strong>{bn ? "২০ / ২০" : "20 / 20"}</strong>
                <b>{bn ? "খাবার বিতরণ" : "Meals shared"}</b>
              </>
            )}
          </div>
          <div className="screenNote">
            <Icon size={18} />
            {bn ? titleBn : titleEn}
          </div>
        </div>
        <div className="bubble" aria-live="polite">
          <Bubble icon={Icon} />
          <div>
            <b>{bn ? titleBn : titleEn}</b>
            <p>{bn ? detailBn : detailEn}</p>
          </div>
        </div>
      </div>
      <div>
        <Heading
          tag={bn ? "অ্যাপের ভেতরে · ডেমো" : "Inside ShareBite · Demo"}
          copy={
            bn
              ? "কে খাবার নিতে যাচ্ছেন, কতক্ষণ সময় আছে আর কখন খাবার পৌঁছাল, সব দেখুন একই জায়গায়।"
              : "Follow the pickup, check the deadline and see when the NGO confirms delivery."
          }
        >
          {bn ? "খাবার এখন " : "Where is "}
          <em>{bn ? "কোথায়?" : "the food?"}</em>
        </Heading>
        <GlideTabs tone="landing" className="tools">
          {previews.map(([Mark, b, e], i) => (
            <button
              key={i}
              aria-pressed={i === tab}
              className={i === tab ? "sel" : ""}
              onClick={() => setTab(i)}
            >
              <Mark size={18} />
              {bn ? b : e}
            </button>
          ))}
        </GlideTabs>
        <button
          className="btn"
          aria-haspopup="dialog"
          onClick={(e) => onVideo(e.currentTarget)}
        >
          <CirclePlay size={20} />
          {bn ? "ডেমো দেখুন" : "View demo"}
        </button>
      </div>
    </div>
  );
}

function Safety({ bn }: { bn: boolean }) {
  const items = [
    [
      CookingPot,
      bn ? "প্রস্তুতির সময় ও অ্যালার্জি" : "Preparation and allergens",
      bn
        ? "কখন রান্না হয়েছে আর কী কী উপকরণ আছে দেখুন।"
        : "Check when the food was prepared and what it contains.",
    ],
    [
      PackageCheck,
      bn ? "প্যাকেট ও সংগ্রহের সময়" : "Packaging and pickup",
      bn
        ? "ঢাকনা ও প্যাকেটের অবস্থা দেখে সময়মতো সংগ্রহ করুন।"
        : "Check the containers are sealed and collect on time.",
    ],
    [
      ScanLine,
      bn ? "হস্তান্তরের প্রমাণ" : "Verified handovers",
      bn
        ? "সংগ্রহ ও ডেলিভারির জন্য আলাদা কোড ব্যবহার করুন।"
        : "Use separate codes at pickup and delivery.",
    ],
  ] as const;
  return (
    <div className="split">
      <div className="food">
        <Photo index={1} />
        <div className="stamp">
          <ShieldCheck size={30} />
          <b>{bn ? "নিরাপদ হস্তান্তর" : "Safe handover"}</b>
        </div>
      </div>
      <div>
        <Heading
          tag={bn ? "খাদ্য নিরাপত্তা" : "Food safety"}
          copy={
            bn
              ? "খাবার নেওয়ার আগে দাতার দেওয়া তথ্য মিলিয়ে নিন।"
              : "Review the donor’s information before pickup."
          }
        >
          {bn ? "প্রতিটি ধাপে " : "Care at "}
          <em>{bn ? "যত্ন" : "every step"}</em>
        </Heading>
        <div className="checklist">
          {items.map(([icon, h, p]) => (
            <div key={h}>
              <Bubble icon={icon} />
              <div>
                <h3>{h}</h3>
                <p>{p}</p>
              </div>
            </div>
          ))}
        </div>
        <details>
          <summary className="textlink">
            {bn ? "নিরাপত্তা নির্দেশিকা" : "Safety guidelines"}
            <ChevronDown size={18} />
          </summary>
          <p>
            {bn
              ? "অ্যাপ নিজে খাবারের গুণমান বা তাপমাত্রা পরীক্ষা করে না। খাবার নিয়ে সন্দেহ হলে বিতরণ বন্ধ রাখুন এবং সংশ্লিষ্ট রেসকিউ থেকে সমস্যা জানান।"
              : "ShareBite does not independently test food quality or temperature. If you have concerns, pause distribution and report the issue from the rescue."}
          </p>
        </details>
      </div>
    </div>
  );
}

function Impact({ bn }: { bn: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<{
    values: number[];
    demo: boolean;
  } | null>();
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        fetch("/api/community-impact", { signal: abort.signal })
          .then((res) => {
            if (!res.ok) throw Error();
            return res.json();
          })
          .then((result) => {
            if (!abort.signal.aborted) setData(result);
          })
          .catch(() => {
            if (!abort.signal.aborted) setData(null);
          });
      },
      { rootMargin: "240px" },
    );
    observer.observe(ref.current!);
    return () => {
      observer.disconnect();
      abort.abort();
    };
  }, [attempt]);
  const metrics = [
    [Utensils, "বেলা খাবার বিতরণ", "Meals shared"],
    [PackageCheck, "সফল বিতরণ", "Distributions"],
    [Building2, "সহযোগী এনজিও", "Partner NGOs"],
    [Bike, "সক্রিয় রাইডার", "Active riders"],
  ] as const;
  return (
    <div ref={ref}>
      <Heading tag={bn ? "কমিউনিটি ইমপ্যাক্ট" : "Community impact"}>
        {bn ? "একসঙ্গে কতটা এগোলাম" : "What we’ve shared together"}
      </Heading>
      <span className="demo">
        {data?.demo && (bn ? "নমুনা তথ্য · " : "Sample data · ")}
        {bn ? "গত ৩০ দিন" : "Last 30 days"}
      </span>
      {data === null ? (
        <button
          className="btn"
          onClick={() => {
            setData(undefined);
            retry((a) => a + 1);
          }}
        >
          {bn
            ? "তথ্য পাওয়া যায়নি। আবার চেষ্টা করুন"
            : "Impact unavailable. Retry"}
        </button>
      ) : (
        <div className="stats" aria-busy={!data}>
          {metrics.map(([Mark, b, e], i) => (
            <div key={i}>
              <Mark size={25} />
              <strong>
                {data
                  ? data.values[i].toLocaleString(bn ? "bn-BD" : "en-US")
                  : "—"}
              </strong>
              {bn ? b : e}
            </div>
          ))}
        </div>
      )}
      {data?.demo && (
        <div className="places">
          <MapPin size={18} />
          {bn ? "সেবার এলাকা" : "Sample areas"}
          {(bn
            ? ["বাড্ডা", "মিরপুর", "ধানমন্ডি", "উত্তরা"]
            : ["Badda", "Mirpur", "Dhanmondi", "Uttara"]
          ).map((a) => (
            <b key={a}>{a}</b>
          ))}
        </div>
      )}
    </div>
  );
}
function Stories({ bn }: { bn: boolean }) {
  const items = [
    [
      Building2,
      bn
        ? "পিকআপের সময়টা আগেই জানা যায়। তাই বিতরণের প্রস্তুতি নিতে সুবিধা হয়।"
        : "Knowing the pickup time helps us prepare for distribution.",
      bn ? "রাশেদা" : "Rasheda",
      bn ? "এনজিও সমন্বয়ক" : "NGO coordinator",
    ],
    [
      Bike,
      bn
        ? "বাসায় ফেরার পথেই একদিন খাবার পৌঁছে দিলাম। সেই থেকেই শুরু।"
        : "My first delivery was on my way home. That’s how I started.",
      bn ? "তানভীর" : "Tanvir",
      bn ? "রাইডার" : "Rider",
    ],
  ] as const;
  return (
    <>
      <Heading tag={bn ? "মানুষের গল্প" : "Community stories"}>
        {bn ? "খাবারের পেছনে " : "The people behind "}
        <em>{bn ? "যাঁরা আছেন" : "each meal"}</em>
      </Heading>
      <span className="demo">{bn ? "ডেমো গল্প" : "Demo stories"}</span>
      <div className="storygrid">
        <div className="lead">
          <Photo index={0} />
          <div>
            <small>{bn ? "দাতার অভিজ্ঞতা" : "A donor’s story"}</small>
            <h3>
              {bn
                ? "“অনুষ্ঠানে খাবার বেঁচে গেলে এখন জানি কাকে জানাব।”"
                : "“Now I know who to reach when we have extra meals after an event.”"}
            </h3>
            <p>{bn ? "ফারহানা · ঢাকা" : "Farhana · Dhaka"}</p>
          </div>
        </div>
        <div className="quotes">
          {items.map(([icon, text, name, role]) => (
            <div className="quote" key={name}>
              <Quote size={27} />
              <h3>“{text}”</h3>
              <div className="person">
                <Bubble icon={icon} />
                <b>
                  {name} <span>· {role}</span>
                </b>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

function Questions({ bn, support }: { bn: boolean; support: string }) {
  const [group, setGroup] = useState(0);
  const [open, setOpen] = useState<number | null>(0);
  const labels = bn
    ? ["সাধারণ", "দাতা", "এনজিও", "রাইডার"]
    : ["General", "Donor", "NGO", "Rider"];
  const questions = [
    [
      1,
      "খাবার দান করতে কি খরচ হয়?",
      "না। শেয়ারবাইটে বাড়তি খাবারের পোস্ট দিতে কোনো ফি লাগে না।",
      "Does it cost anything to donate?",
      "There’s no fee to post extra food on ShareBite.",
    ],
    [
      1,
      "কেউ খাবার বুক না করলে কী করব?",
      "পোস্টে সময় ও এলাকা ঠিক আছে কি না দেখুন। সংগ্রহের সময়সীমা পেরিয়ে গেলে সেই পোস্ট থেকে খাবার দেওয়া যাবে না।",
      "What if nobody claims my food?",
      "Check the pickup time and area. Once the pickup deadline passes, the post is no longer available for collection.",
    ],
    [
      2,
      "রাইডার পাওয়া না গেলে কী হবে?",
      "ক্লেইম খুলে রাইডার না পাওয়ার অপশন দেখুন। সুযোগ থাকলে এনজিও নিজে সংগ্রহ করতে পারে।",
      "What if no rider is available?",
      "Open the claim and check the rider alternatives. The NGO can arrange self-pickup when eligible.",
    ],
    [
      3,
      "খাবারে সমস্যা থাকলে কীভাবে জানাব?",
      "সংশ্লিষ্ট রেসকিউ বা মিশন খুলে সমস্যা জানান। বিবরণ ও প্রয়োজনীয় ছবি দিন।",
      "How do I report a problem with the food?",
      "Open the rescue or mission, select Report an issue and add details and photos.",
    ],
    [
      1,
      "আমার ঠিকানা কারা দেখতে পাবেন?",
      "খাবার খোঁজার সময় আনুমানিক এলাকা দেখা যায়। সঠিক ঠিকানা দেখার অনুমতি রেসকিউতে দায়িত্ব অনুযায়ী দেওয়া হয়।",
      "Who sees my address?",
      "Food discovery shows an approximate area. Access to the exact address depends on your role in the rescue.",
    ],
    [
      2,
      "এনজিও যাচাইয়ের অবস্থা কোথায় দেখব?",
      "এনজিও প্রোফাইল থেকে যাচাই পেজে গিয়ে নিবন্ধন নথি ও বর্তমান অবস্থা দেখুন।",
      "Where can I check NGO verification?",
      "Open Verification in the NGO profile to review your document and status.",
    ],
    [
      3,
      "লোকেশন শেয়ার কীভাবে করব?",
      "চলমান মিশন খুলে লাইভ জিপিএস চালু করুন এবং ব্রাউজারে লোকেশন ব্যবহারের অনুমতি দিন।",
      "How do I share my location?",
      "In the active mission, start live GPS and grant location permission in your browser.",
    ],
  ] as const;
  return (
    <div className="split">
      <div>
        <Heading
          tag={bn ? "সাধারণ প্রশ্ন" : "FAQs"}
          copy={
            bn
              ? "খাবার পোস্ট করা থেকে বিতরণ পর্যন্ত দরকারি কিছু উত্তর।"
              : "Answers about posting, collecting and delivering food."
          }
        >
          {bn ? "কিছু জানতে " : "Have a "}
          <em>{bn ? "চান?" : "question?"}</em>
        </Heading>
        <Link className="textlink" href={support}>
          <MessagesSquare />
          {bn ? "সহায়তা নিন" : "Get help"}
          <ArrowRight size={18} />
        </Link>
        <Image src="/journey-dhaka.svg" width={600} height={125} alt="" />
      </div>
      <div>
        <GlideTabs tone="landing" className="tools">
          {labels.map((title, i) => (
            <button
              key={i}
              className={group === i ? "sel" : ""}
              aria-pressed={group === i}
              onClick={() => {
                setGroup(i);
                setOpen(0);
              }}
            >
              {title}
            </button>
          ))}
        </GlideTabs>
        {questions
          .filter(([role], i) => (group ? role === group : i < 5))
          .map(([, q, a, en, answer], i) => (
            <div className="question" key={i}>
              <button
                aria-expanded={open === i}
                onClick={() => setOpen(open === i ? null : i)}
              >
                {bn ? q : en}
                {open === i ? <Minus size={18} /> : <Plus size={18} />}
              </button>
              {open === i && <p>{bn ? a : answer}</p>}
            </div>
          ))}
      </div>
    </div>
  );
}

export function LandingSections({
  mobile = false,
  onVideo,
}: {
  mobile?: boolean;
  onVideo: Video;
}) {
  const bn = useLanguage().language === "bn";
  const { session } = useMockAuth();
  const prefix = mobile ? "mobile-" : "";
  const start = session
    ? getRoleLandingRoute(session.role)
    : ROUTES.auth.roleSelection;
  const support =
    session?.role === "NGO"
      ? ROUTES.ngo.support
      : session?.role === "VOLUNTEER"
        ? ROUTES.volunteer.support
        : session?.role === "DONOR"
          ? ROUTES.donor.support
          : session
            ? start
            : ROUTES.auth.login;
  const food =
    session?.role === "NGO"
      ? ROUTES.ngo.discover
      : session
        ? ROUTES.auth.registerNgo
        : ROUTES.auth.login +
          "?next=" +
          encodeURIComponent(ROUTES.ngo.discover);
  const roles = [
    [
      1,
      HandHeart,
      bn ? "খাবার দিতে চাই" : "Give extra food",
      bn
        ? "বাড়ি, রেস্তোরাঁ বা অনুষ্ঠানের বাড়তি খাবার শেয়ার করুন।"
        : "Share extra food from your home, restaurant or event.",
      bn ? "দাতা হিসেবে যোগ দিন" : "Join as a food donor",
      ROUTES.auth.registerDonor,
    ],
    [
      4,
      Building2,
      bn ? "খাবার সংগ্রহ করতে চাই" : "Collect food",
      bn
        ? "এনজিওর পক্ষ থেকে খাবার সংগ্রহ ও বিতরণ করুন।"
        : "Collect and distribute meals for your community.",
      bn ? "এনজিও নিবন্ধন করুন" : "Register an NGO",
      ROUTES.auth.registerNgo,
    ],
    [
      3,
      Bike,
      bn ? "খাবার পৌঁছে দিতে চাই" : "Deliver food",
      bn
        ? "সুবিধামতো কাছের ডেলিভারি বেছে নিন।"
        : "Choose a nearby pickup when you’re available.",
      bn ? "রাইডার হিসেবে যোগ দিন" : "Join as a rider",
      ROUTES.auth.registerVolunteer,
    ],
  ] as const;
  const process = mobile ? "mobile-process" : "how-it-works";
  const links = [
    [
      bn ? "শেয়ারবাইট" : "ShareBite",
      [
        [bn ? "কাজের ধাপ" : "Rescue steps", "#" + process],
        [bn ? "খাদ্য নিরাপত্তা" : "Food Safety", "#" + prefix + "standards"],
        [
          bn ? "কমিউনিটি ইমপ্যাক্ট" : "Community Impact",
          "#" + prefix + "impact",
        ],
      ],
    ],
    [
      bn ? "পোর্টাল" : "Portals",
      [
        [bn ? "দাতা" : "Donor", ROUTES.donor.dashboard],
        [bn ? "এনজিও" : "NGO", ROUTES.ngo.dashboard],
        [bn ? "রাইডার" : "Rider", ROUTES.volunteer.dashboard],
      ],
    ],
    [
      bn ? "সহায়তা" : "Help",
      [
        [bn ? "সাধারণ প্রশ্ন" : "FAQ", "#" + prefix + "faq"],
        [bn ? "সহায়তা কেন্দ্র" : "Help center", support],
        [
          session ? (bn ? "ড্যাশবোর্ড" : "Dashboard") : bn ? "লগইন" : "Sign in",
          session ? start : ROUTES.auth.login,
        ],
      ],
    ],
  ] as const;
  function block(id: string, name: string, content: ReactNode) {
    return (
      <section id={id} className={name}>
        <div
          className={layout.container}
          data-home-container={mobile ? undefined : name}
        >
          <div className="inner">{content}</div>
        </div>
      </section>
    );
  }
  return (
    <div className="sb-landing">
      {block(process, "journey", <Journey bn={bn} />)}
      {block(
        prefix + "preview",
        "show",
        <Showcase bn={bn} onVideo={onVideo} />,
      )}
      {block(prefix + "standards", "safety", <Safety bn={bn} />)}
      {block(prefix + "impact", "impact", <Impact bn={bn} />)}
      {block(prefix + "reviews", "stories", <Stories bn={bn} />)}
      {block(
        mobile ? "mobile-roles" : "partners",
        "join",
        <>
          <Heading tag={bn ? "শেয়ারবাইটের সঙ্গে যুক্ত হন" : "Join ShareBite"}>
            {bn
              ? "আপনি কীভাবে সাহায্য করতে চান?"
              : "How would you like to help?"}
          </Heading>
          <div className="rolecards">
            {roles.map(([index, icon, title, copy, label, href]) => (
              <Link className="role" key={index} href={href} aria-label={label}>
                <Photo index={index} />
                <div>
                  <Bubble icon={icon} />
                  <h3>{title}</h3>
                  <p>{copy}</p>
                  <span className="textlink">
                    {label}
                    <ArrowUpRight size={18} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <Link id={prefix + "food"} className="textlink" href={food}>
            <Building2 size={18} />
            {bn ? "এনজিওর জন্য খাবার খুঁজছেন?" : "Find food for your NGO"}
            <ArrowRight size={18} />
          </Link>
        </>,
      )}
      {block(prefix + "faq", "faq", <Questions bn={bn} support={support} />)}
      <section className="call">
        <div
          className={layout.container}
          data-home-container={mobile ? undefined : "cta"}
        >
          <div className="inner">
            <h2>
              {bn ? "একটি খাবার। " : "One meal. "}
              <span>{bn ? "একটি হাসি।" : "One smile."}</span>
            </h2>
            <p>
              {bn
                ? "আপনার বাড়তি খাবার হতে পারে কারও আজকের আহার।"
                : "Your extra food could be someone’s meal today."}
            </p>
            <Link className="btn" href={start}>
              {session
                ? bn
                  ? "ড্যাশবোর্ডে যান"
                  : "Continue to dashboard"
                : bn
                  ? "আজই যুক্ত হন"
                  : "Join ShareBite"}
              <ArrowRight size={18} />
            </Link>
          </div>
        </div>
        <div className="town" />
        <div className="cycle" aria-hidden="true">
          <Bike size={50} />
        </div>
      </section>
      <footer>
        <div
          className={layout.container}
          data-home-container={mobile ? undefined : "footer"}
        >
          <div className="inner">
            <div className="footcols">
              <div>
                <BrandLogo variant="classic" />
                <p>
                  {bn
                    ? "খাবার ভাগ করি। অপচয় কমাই।"
                    : "Share a meal. Feed a neighbour."}
                </p>
              </div>
              {links.map(([title, items]) => {
                const list = items.map(([label, href]) => (
                  <Link href={href} key={label}>
                    {label}
                  </Link>
                ));
                return mobile ? (
                  <details key={title}>
                    <summary>
                      {title}
                      <ChevronDown size={18} />
                    </summary>
                    {list}
                  </details>
                ) : (
                  <div key={title}>
                    <b>{title}</b>
                    {list}
                  </div>
                );
              })}
            </div>
            <div className="bottom">
              <span>
                ©{" "}
                {new Date()
                  .getFullYear()
                  .toLocaleString(bn ? "bn" : "en", {
                    useGrouping: false,
                  })}{" "}
                ShareBite BD
              </span>
              <LanguageSwitch />
              <a
                href={mobile ? "#mobile-home" : "#hero"}
                aria-label={bn ? "উপরে ফিরুন" : "Back to top"}
              >
                <ArrowUpCircle size={25} />
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
