"use client";
import Link from "next/link";
import { ArrowRight, Building2, Check, CircleHelp, ClipboardCheck, MapPin, Plus, ShieldCheck, UserRound } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { FoodBoxIcon, LiveIcon } from "@/components/motion/live-icon";
import { useLanguage } from "@/lib/i18n/language-context";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { VerificationStatus } from "@/lib/constants/domain";
import { ROUTES } from "@/lib/routes";
import type { DonorDashboardData } from "@/features/donor-dashboard/types";
import styles from "./donor-first-donation.module.css";

export function DonorFirstDonation({ setup }: { setup: DonorDashboardData["setup"] }) {
  const tx = useUiText(), { language } = useLanguage();
  const verified = setup.verificationStatus === VerificationStatus.VERIFIED;
  const rejected = setup.verificationStatus === VerificationStatus.REJECTED;
  const steps = [
    { id: "contact", icon: UserRound, title: "Contact details", detail: "Keep your name and phone ready for collection.", done: setup.hasContact, href: ROUTES.donor.editProfile, action: "Add contact details" },
    { id: "address", icon: MapPin, title: "Pickup address", detail: "Save where the rider should collect your food.", done: setup.hasPickupAddress, href: ROUTES.donor.addresses, action: "Add pickup address" },
    { id: "verification", icon: ShieldCheck, title: "Account verification", detail: verified ? "Your donor account is verified for publishing." : rejected ? "Read the admin feedback and update your document." : "Open your profile to submit documents or check review status.", done: verified, href: ROUTES.donor.profile, action: rejected ? "Review feedback" : "View verification" },
  ];
  const completed = steps.filter(step => step.done).length;
  const next = !setup.hasContact ? steps[0] : !setup.hasPickupAddress ? steps[1] : undefined;
  return <div className={styles.root} data-testid="donor-first-use">
    <div className={styles.top}>
      <section className={styles.hero} aria-labelledby="donor-empty-heading" data-testid="donor-empty-posts">
        <div className={styles.heroTop}>
          <div>
            <span className={styles.eyebrow}>{tx("A good place to begin")}</span>
            <h2 id="donor-empty-heading">{tx("Your first food rescue starts here.")}</h2>
          </div>
          <span className={styles.heroIcon} aria-hidden="true"><LiveIcon icon={FoodBoxIcon} size={48} motion="ambient" /></span>
        </div>
        <p className={styles.intro}>{tx("Have extra food? Start a post with the quantity, food details and collection time. Verified NGOs can then arrange the rescue.")}</p>
        <div className={styles.actions}>
          <ButtonLink href={next?.href ?? ROUTES.donor.newDonation} leftIcon={next ? <next.icon size={18} /> : <Plus size={18} />} data-testid="donor-first-post-action">
            {tx(next?.action ?? (verified ? "Create your first food post" : "Prepare your first food post"))}
          </ButtonLink>
          <Link href={ROUTES.donor.donations}>{tx("View my posts")}<ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className={styles.note} data-verified={verified}>
          <ShieldCheck size={18} aria-hidden="true" />
          <p>{tx(next ? "Complete these details so the NGO and rider can reach you." : verified ? "You are verified. Add food details to begin your first donation." : "You can prepare a draft. Publishing requires administrator verification.")}</p>
        </div>
      </section>

      <section className={styles.checklist} aria-labelledby="donor-setup-heading" data-testid="donor-setup-checklist">
        <div className={styles.sectionHeader}><span className={styles.smallIcon}><ClipboardCheck size={20} aria-hidden="true" /></span><div><h2 id="donor-setup-heading">{tx("Make your account ready")}</h2><p>{tx("{0} of {1} setup steps complete", completed.toLocaleString(language === "bn" ? "bn-BD" : "en-BD"), (3).toLocaleString(language === "bn" ? "bn-BD" : "en-BD"))}</p></div></div>
        <div className={styles.progress} aria-hidden="true">{steps.map(step => <span key={step.id} data-done={step.done} />)}</div>
        <ul className={styles.steps}>{steps.map(step => <li key={step.id} data-testid={`donor-setup-${step.id}`} data-complete={step.done}>
          <Link href={step.href}>
            <span className={styles.stepIcon} data-done={step.done}>{step.done ? <Check size={17} aria-hidden="true" /> : <step.icon size={17} aria-hidden="true" />}</span>
            <span className={styles.stepCopy}><strong>{tx(step.title)}</strong><span>{tx(step.detail)}</span></span>
            <span className={styles.stepEnd}>{step.done ? tx(step.id === "verification" ? "Verified" : "Saved") : <ArrowRight size={15} aria-hidden="true" />}</span>
          </Link>
        </li>)}</ul>
      </section>
    </div>

    <div className={styles.bottom}>
      <section className={styles.preparation} aria-labelledby="donor-prepare-heading">
        <div className={styles.sectionHeader}><span className={styles.smallIcon}><FoodBoxIcon size={21} aria-hidden="true" /></span><div><h2 id="donor-prepare-heading">{tx("Before your first post")}</h2><p>{tx("A few clear details make collection easier.")}</p></div></div>
        <ul className={styles.tips}>{["Food type, quantity and allergens", "Preparation time and safe storage", "Pickup location and collection window"].map(tip => <li key={tip}><span className={styles.tipDot} aria-hidden="true" />{tx(tip)}</li>)}</ul>
        <Link className={styles.textLink} href={ROUTES.donor.support}><CircleHelp size={16} aria-hidden="true" />{tx("Need help with your first donation?")}<ArrowRight size={15} aria-hidden="true" /></Link>
      </section>
      <section className={styles.partners} aria-labelledby="donor-first-partners-heading">
        <span className={styles.partnerIcon} aria-hidden="true"><Building2 size={28} /></span>
        <h2 id="donor-first-partners-heading">{tx("Meet your rescue partners")}</h2>
        <p>{tx("Explore verified NGOs and their service areas before posting. A rescue starts when an NGO claims your food.")}</p>
        <Link className={styles.textLink} href={ROUTES.donor.ngos}>{tx("Explore partner NGOs")}<ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </div>
  </div>;
}
