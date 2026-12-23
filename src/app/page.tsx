import type { Metadata } from "next";
import { FirstVisitIntro } from "@/components/home/first-visit-intro";
import { HomeView } from "@/components/home/home-view";

export const metadata: Metadata = {
  title: "ShareBite BD — স্মার্ট উদ্বৃত্ত খাদ্য সুরক্ষা নেটওয়ার্ক",
  description:
    "বাংলাদেশের ক্যাফেটেরিয়া, রেস্তোরাঁ ও বিয়ের মেজবানের অতিরিক্ত খাবার নষ্ট না করে সঠিক সময়ে নিবন্ধিত এনজিও ও মানুষের কাছে পৌঁছে দেওয়ার প্ল্যাটফর্ম।",
};

export default function HomePage() {
  if (process.env.NEXT_PUBLIC_DEMO_BUILD !== "true" || process.env.SHAREBITE_SHOW_INTRO === "false") return <HomeView />;
  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches&&window.sessionStorage.getItem('sharebite_intro_seen')!=='1'){document.documentElement.dataset.sbIntro='active';setTimeout(function(){delete document.documentElement.dataset.sbIntro;},9500);}}catch{}",
        }}
      />
      <FirstVisitIntro />
      <HomeView />
    </>
  );
}
