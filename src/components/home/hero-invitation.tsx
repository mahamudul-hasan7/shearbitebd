"use client";

import { useLanguage } from "@/lib/i18n/language-context";
import styles from "./home-slogan.module.css";

export function HeroTitle({mobile = false}: {mobile?: boolean}) {
  const bn = useLanguage().language === "bn";
  return <>
    <h1 id={mobile ? "mobile-home-title" : undefined} className={styles.slogan}>
    <span>{bn ? "খাবার ভাগ করি।" : "Share a meal."}</span>
    <span className={styles.accent}>{bn ? "অপচয় কমাই।" : "Feed a neighbour."}
      <svg viewBox="0 0 196 14" aria-hidden="true" preserveAspectRatio="none">
        <path d="M2 11Q83 -6 193 5Q199 8 191 9Q92 5 4 14Z" fill="currentColor" />
      </svg>
    </span>
    </h1>
    <p className={styles.intro}>
      {bn
          ? "বাড়িতে, রেস্তোরাঁয় বা অনুষ্ঠানে খাবার বেঁচেছে? পোস্ট দিন। যাচাইকৃত এনজিও ও রাইডার মিলে তা পৌঁছে দেবেন মানুষের কাছে।"
          : "Have extra food after a meal or event? Share it with a verified NGO. A volunteer rider can help deliver it."}
      </p>
  </>;
}
