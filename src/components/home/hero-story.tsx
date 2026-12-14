"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { cn } from "@/lib/utils";
import photographs from "./hero-photos.json";
import layout from "./home-layout.module.css";

const rescuePhotos = photographs.slice(1);
const slideDuration = 6500;
const loadTimeout = 12000;
const DESKTOP_SLIDE_POSITIONS: Record<number, string> = {
  1: "center",
  2: "64% 45%",
  3: "48% 35%",
  4: "78% 42%",
};

export function HeroStoryMedia({
  className,
  imageClassName,
  backdropTestId,
  desktopRightFramed = false,
  children,
}: {
  className?: string;
  imageClassName?: string;
  backdropTestId?: string;
  desktopRightFramed?: boolean;
  children?: ReactNode;
}) {
  const tx = useUiText();
  const backdrop = useRef<HTMLDivElement>(null);
  const [rotating, setRotating] = useState(false);
  const [{ active, previous, pending }, setSlide] = useState<{
    active: number;
    previous: number | null;
    pending: number | null;
  }>({ active: 0, previous: null, pending: null });

  useEffect(() => {
    const element = backdrop.current;
    if (!element) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let inView = false;
    const update = () => setRotating(inView && !motion.matches && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      update();
    });
    observer.observe(element);
    motion.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(() => {
      const next = ((pending ?? active) + 1) % photographs.length;
      setSlide({ active, previous: null, pending: next === active ? (next + 1) % photographs.length : next });
    }, pending === null ? slideDuration : loadTimeout);
    return () => window.clearTimeout(timer);
  }, [active, pending, rotating]);

  const layers = [previous, active, rotating ? pending : null].filter(index => index !== null);
  return (
    <div ref={backdrop} className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} data-testid={backdropTestId}>
      <div className="absolute inset-0" data-testid="hero-story-media">
        {layers.map(index => {
          const photo = photographs[index];
          return (
            <Image
              key={photo.src}
              src={photo.src}
              alt={index === active ? tx(photo.alt) : ""}
              data-active={index === active ? "true" : undefined}
              fill
              preload={index === 0}
              loading={index === 0 ? undefined : "eager"}
              sizes="(max-width: 639px) 640px, (min-width: 1600px) 1600px, 100vw"
              draggable={false}
              className={cn(
                "object-cover",
                desktopRightFramed && index > 0 && (index === 2 ? "box-border lg:pl-[35%]" : "box-border lg:pl-[40%]"),
                imageClassName,
                index === pending && "opacity-0",
                index === active && previous !== null && layout.heroPhotoFade,
              )}
              style={
                index === 0
                  ? undefined
                  : {
                      objectPosition:
                        (desktopRightFramed ? DESKTOP_SLIDE_POSITIONS[index] : undefined) ?? photo.position,
                    }
              }
              onLoad={index === pending ? () => {
                setSlide(current => current.pending === index
                  ? { active: index, previous: current.active, pending: null }
                  : current);
              } : undefined}
            />
          );
        })}
      </div>
      {children}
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
