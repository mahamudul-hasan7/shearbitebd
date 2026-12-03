"use client";

import Image from "next/image";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { cn } from "@/lib/utils";
import photographs from "./hero-photos.json";

const [hero, ...rescuePhotos] = photographs;

export function HeroStoryMedia({ className, imageClassName }: { className?: string; imageClassName?: string }) {
  const tx = useUiText();
  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} data-testid="hero-story-media">
      <Image
        src={hero.src}
        alt={tx(hero.alt)}
        fill
        preload
        sizes="(max-width: 639px) 640px, (min-width: 1600px) 1600px, 100vw"
        draggable={false}
        className={cn("object-cover", imageClassName)}
      />
    </div>
  );
}

export function RescuePhotoStrip() {
  const tx = useUiText();
  return (
    <div className="mt-6 grid grid-cols-2 gap-3 lg:mt-8 lg:grid-cols-4 lg:gap-5"
      role="group" aria-label={tx("Food rescue in pictures")} data-testid="rescue-photo-strip">
      {rescuePhotos.map(photo => (
        <figure key={photo.src} className="min-w-0 overflow-hidden rounded-2xl border border-emerald-100 bg-white/80">
          <div className="relative aspect-[3/2] bg-emerald-50">
            <Image
              src={photo.src}
              alt={tx(photo.alt)}
              fill
              sizes="(min-width: 1600px) 370px, (min-width: 1024px) 25vw, (min-width: 700px) 320px, 50vw"
              className="object-cover"
              style={{ objectPosition: photo.position }}
            />
          </div>
          <figcaption className="p-2.5 text-xs font-semibold leading-relaxed text-emerald-900 lg:p-3 lg:text-sm">
            {tx(photo.label)}
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

export function HeroPhotoCredits({ className }: { className?: string }) {
  const tx = useUiText();
  return (
    <a className={className} href="/images/hero/CREDITS.md" target="_blank" rel="noreferrer">
      {tx("AI image credits")}
    </a>
  );
}
