"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useUiText } from "@/lib/i18n/use-ui-text";
import { cn } from "@/lib/utils";
import styles from "./hero-story.module.css";
import photographs from "./hero-photos.json";

export const HERO_INTERVAL_MS = 6_000;
export const HERO_SLIDES = photographs;

type StoryState = {index:number;ready:boolean[];requested:boolean[];failed:boolean[];pending?:number;revision:number};
type StoryAction = {type:"loaded"|"request"|"select"|"failed";index:number} | {type:"advance";from:number;index:number};
const initialState:StoryState = {index:0,ready:HERO_SLIDES.map(()=>false),requested:HERO_SLIDES.map((_,i)=>i===0),failed:HERO_SLIDES.map(()=>false),revision:0};

function reducer(state:StoryState,action:StoryAction):StoryState {
  const index=action.index;
  if (action.type === "request") return state.requested[index] ? state : {...state,requested:state.requested.map((value,i)=>value || i===index)};
  if (action.type === "loaded") {
    if(state.ready[index]) return state;
    const switchToLoaded=state.pending===index || state.failed[state.index];
    return {...state,ready:state.ready.map((value,i)=>value || i===index),...(switchToLoaded ? {index,pending:undefined,revision:state.revision+1} : {})};
  }
  if (action.type === "failed") return {...state,failed:state.failed.map((value,i)=>value || i===index),pending:state.pending===index ? undefined : state.pending};
  if (action.type === "select") {
    if(state.failed[index]) return state;
    if(state.ready[index]) return {...state,index,pending:undefined,revision:state.revision+1};
    return {...state,pending:index,requested:state.requested.map((value,i)=>value || i===index)};
  }
  if(action.type !== "advance" || state.index !== action.from || state.pending !== undefined || !state.ready[index]) return state;
  return {...state,index,revision:state.revision+1};
}

function subscribeMotionPolicy(notify:()=>void) {
  const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
  document.addEventListener("visibilitychange",notify);
  preference.addEventListener("change",notify);
  return ()=>{document.removeEventListener("visibilitychange",notify);preference.removeEventListener("change",notify);};
}
function motionPolicy() {return !document.hidden && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;}

type StoryContext = {
  state:StoryState;cycling:boolean;inView:boolean;paused:boolean;motionAllowed:boolean;
  dispatch:(action:StoryAction)=>void;stepSlide:(delta:-1 | 1)=>void;togglePaused:()=>void;register:(element:HTMLElement)=>()=>void;
};
const Context=createContext<StoryContext | null>(null);
export function useHeroStory() {const story=useContext(Context);if(!story) throw new Error("Hero story provider is missing");return story;}

export function HeroStoryProvider({children}:{children:ReactNode}) {
  const [state,dispatch]=useReducer(reducer,initialState);
  const [paused,setPaused]=useState(false);
  const [inView,setInView]=useState(false);
  const viewports=useRef(new Map<HTMLElement,boolean>());
  const motionAllowed=useSyncExternalStore(subscribeMotionPolicy,motionPolicy,()=>false);
  const register=useCallback((element:HTMLElement)=>{
    const entries=viewports.current;
    entries.set(element,false);
    const observer=new IntersectionObserver(([entry])=>{
      entries.set(element,entry.isIntersecting);
      setInView([...entries.values()].some(Boolean));
    });
    observer.observe(element);
    return ()=>{observer.disconnect();entries.delete(element);};
  },[]);
  const next=HERO_SLIDES.slice(1).map((_,i)=>(state.index+i+1)%HERO_SLIDES.length).find(index=>!state.failed[index]);
  const cycling=motionAllowed && inView && !paused && state.pending===undefined && state.ready[state.index] && next!==undefined && state.ready[next];

  const stepSlide=useCallback((delta:-1 | 1)=>{
    const len=HERO_SLIDES.length;
    const target=HERO_SLIDES.slice(1).map((_,i)=>(state.index+delta*(i+1)+len)%len).find(index=>!state.failed[index]);
    if(target!==undefined) dispatch({type:"select",index:target});
  },[state.index,state.failed]);

  // Prefetch following images after the active image loads so sliding is instant.
  useEffect(()=>{
    if(!inView || (!state.ready[state.index] && !state.failed[state.index])) return;
    const pendingIndexes=HERO_SLIDES.map((_,i)=>i).filter(i=>!state.requested[i] && !state.failed[i]);
    if(pendingIndexes.length===0) return;
    const requestAll=()=>pendingIndexes.forEach(index=>dispatch({type:"request",index}));
    if(typeof window.requestIdleCallback === "function") {
      const id=window.requestIdleCallback(requestAll,{timeout:1200});
      return ()=>window.cancelIdleCallback(id);
    }
    const id=window.requestAnimationFrame(requestAll);
    return ()=>window.cancelAnimationFrame(id);
  },[inView,state.requested,state.ready,state.failed,state.index]);

  // One timer drives both responsive views, the photograph and the slogan animation.
  useEffect(()=>{
    if(!cycling || next===undefined) return;
    const id=window.setTimeout(()=>dispatch({type:"advance",from:state.index,index:next}),HERO_INTERVAL_MS);
    return ()=>window.clearTimeout(id);
  },[cycling,next,state.index,state.revision]);

  const value=useMemo(()=>({state,cycling,inView,paused,motionAllowed,dispatch,stepSlide,togglePaused:()=>setPaused(value=>!value),register}),[state,cycling,inView,paused,motionAllowed,stepSlide,register]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function HeroStoryMedia({imageClassName}:{imageClassName?:string}) {
  const tx=useUiText();
  const {state,dispatch,register}=useHeroStory();
  const ref=useRef<HTMLDivElement>(null);
  useEffect(()=>{const element=ref.current;if(element) return register(element);},[register]);
  return <div ref={ref} className={styles.media} role="img" aria-label={tx(HERO_SLIDES[state.index].alt)} data-testid="hero-story-media" data-slide={state.index}>
    {HERO_SLIDES.map((slide,index)=>state.requested[index] && !state.failed[index] && <Image key={slide.src} src={slide.src} alt="" aria-hidden="true" fill priority={index===0} loading={index===0 ? undefined : state.pending===index ? "eager" : "lazy"} sizes="(min-width: 1280px) 590px, (min-width: 1024px) 46vw, (min-width: 640px) 656px, calc(100vw - 32px)" draggable={false} style={{objectPosition:slide.position}} className={cn(styles.image,imageClassName)} data-active={index===state.index} onLoad={()=>dispatch({type:"loaded",index})} onError={()=>dispatch({type:"failed",index})} />)}
  </div>;
}

export function HeroStoryFigure({className}:{className?:string}) {
  const tx=useUiText();
  const {state}=useHeroStory();
  const slide=HERO_SLIDES[state.index];
  return <figure className={cn(styles.figure,className)} data-testid="hero-story-figure">
    <div className={styles.photoFrame}>
      <HeroStoryMedia />
      <span className={styles.photoEyebrow}>{tx("Scenes of sharing in Bangladesh")}</span>
      <span className={styles.photoNumber} aria-hidden="true">{String(state.index+1).padStart(2,"0")} / {String(HERO_SLIDES.length).padStart(2,"0")}</span>
    </div>
    <figcaption className={styles.caption}>
      <p className={styles.photoTitle}>{tx(slide.label)}</p>
      <HeroStoryControls />
      <details className={styles.credits}>
        <summary>{tx("Photo credits")}</summary>
        <p><a href={slide.source} target="_blank" rel="noreferrer">{slide.title}</a> — {slide.author} · <a href={slide.licenseUrl} target="_blank" rel="noreferrer">{slide.license}</a></p>
        <p>{tx("Resized and cropped for display.")} {tx("Illustrative photographs; not ShareBite BD operations.")}</p>
        <a href="/images/hero/CREDITS.md" target="_blank" rel="noreferrer">{tx("All photograph credits")}</a>
      </details>
    </figcaption>
  </figure>;
}

export function HeroStoryControls({className}:{className?:string}) {
  const tx=useUiText();
  const {state,dispatch,stepSlide,paused,togglePaused,motionAllowed}=useHeroStory();
  return <div className={cn(styles.controls,className)} role="group" aria-label={tx("Landing photo controls")} data-testid="hero-story-controls">
    <button type="button" className={styles.navButton} aria-label={tx("Previous photo")} onClick={()=>stepSlide(-1)}><ChevronLeft size={14} aria-hidden="true" /></button>
    {HERO_SLIDES.map((slide,index)=><button key={slide.src} type="button" className={styles.dotButton} aria-label={tx("Show photo {0}: {1}",index+1,tx(slide.label))} aria-pressed={index===state.index} aria-busy={index===state.pending} disabled={state.failed[index]} onClick={()=>dispatch({type:"select",index})}><span className={styles.dot} /></button>)}
    <button type="button" className={styles.navButton} aria-label={tx("Next photo")} onClick={()=>stepSlide(1)}><ChevronRight size={14} aria-hidden="true" /></button>
    <button type="button" className={styles.pauseButton} aria-label={tx(paused ? "Play slideshow" : "Pause slideshow")} aria-pressed={paused} disabled={!motionAllowed} onClick={togglePaused}>{paused || !motionAllowed ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}</button>
  </div>;
}

export function HeroSloganLine({children,className}:{children:string;className?:string}) {
  const {state,cycling,inView,paused,motionAllowed}=useHeroStory();
  const text=children.replace(/[.।]+\s*$/u,"");
  const cursorRunning=(motionAllowed && inView && !paused) || cycling;

  return <span className={styles.sloganLine} data-testid="hero-slogan-line" data-slide={state.index} data-running={cursorRunning}>
    <span className={styles.reserved} aria-hidden="true">{text}<i className={styles.cursorSpace} /></span>
    <span className={cn(styles.animatedLine,className)} aria-hidden="true">{text}<i className={styles.cursor} /></span>
    <span className="sr-only">{text}</span>
  </span>;
}
