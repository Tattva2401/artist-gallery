"use client";
import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import Bloom from "./Bloom";
import { setupWelcome } from "./welcomeMotion";

export default function Welcome() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => setupWelcome(ref.current!),[]);
  return <div ref={ref} className="studio-welcome">
    <div className="arrival" aria-hidden="true">
      <div className="arrival-paper"/>
      <div className="arrival-seal">
        <div className="halo"><i/><i/><i/><i/></div>
        <Bloom/>
        <div className="orbit"><i/></div>
      </div>
    </div>
    <button className="arrival-skip" type="button">Skip intro <X size={14}/></button>
  </div>;
}
