"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import { LogoMark } from "@/components/Logo";
import { designFonts } from "@/lib/fonts";
import { startLanding } from "./engine";
import { miniWheel } from "./math";
import "./landing.css";

/**
 * The signed-out front door (design/Celestara_landing.html): a pinned scroll
 * story - a flight through a zodiac wheel into a chart - then a panel saying
 * what is inside. The chart on it is an illustration, not anyone's chart.
 *
 * React renders this markup once; engine.ts drives every animated style from
 * scroll position, so nothing here holds state.
 */
const MINI_WHEEL = miniWheel();

/** A tiny sample of the chart each callout opens: shapes only (the callout's own text says what it is). */
function Mini({ kind }: { kind: "dasha" | "transit" | "moon" | "compare" }) {
  const rose = "rgba(236,170,200,.55)";
  const gold = "#f4d27a";
  if (kind === "dasha") {
    // a Dasha timeline: periods of different lengths, the current one lit
    const widths = [30, 22, 38, 26, 34];
    let x = 0;
    return (
      <svg className="mini" viewBox="0 0 156 20" width="156" height="20" aria-hidden="true" focusable="false">
        {widths.map((w, i) => {
          const r = <rect key={i} x={x} y={i === 1 ? 2 : 5} width={w} height={i === 1 ? 14 : 10} rx="2" fill={i === 1 ? gold : rose} />;
          x += w + 2;
          return r;
        })}
      </svg>
    );
  }
  if (kind === "compare") {
    // the tropical and sidereal zodiacs, shifted by the ayanamsa
    return (
      <svg className="mini" viewBox="0 0 156 26" width="156" height="26" aria-hidden="true" focusable="false">
        <rect x="0" y="2" width="132" height="8" rx="2" fill={rose} />
        <rect x="24" y="16" width="132" height="8" rx="2" fill={gold} />
        <path d="M0 13h24" stroke={gold} strokeWidth="1" strokeDasharray="2 2" />
      </svg>
    );
  }
  const ticks = kind === "moon" ? 27 : 12;
  return (
    <svg className="mini" viewBox="0 0 40 40" width="40" height="40" aria-hidden="true" focusable="false">
      <circle cx="20" cy="20" r="17" fill="none" stroke={rose} strokeWidth="1" />
      {Array.from({ length: ticks }, (_, i) => {
        const a = (i / ticks) * Math.PI * 2 - Math.PI / 2;
        const lit = (kind === "moon" && i === 4) || (kind === "transit" && i === 10);
        const r1 = lit ? 12 : 14;
        return <line key={i} x1={20 + 17 * Math.cos(a)} y1={20 + 17 * Math.sin(a)} x2={20 + r1 * Math.cos(a)} y2={20 + r1 * Math.sin(a)} stroke={lit ? gold : rose} strokeWidth={lit ? 2.4 : 1} />;
      })}
      {kind === "moon" ? (
        <circle cx="20" cy="20" r="5" fill="#e6ebf4" />
      ) : (
        [[20, 9, 1], [28, 24, 0], [12, 26, 0]].map(([cx, cy, on], i) => <circle key={i} cx={cx} cy={cy} r={on ? 3 : 2.2} fill={on ? gold : "#e6ebf4"} />)
      )}
    </svg>
  );
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    return startLanding(root.current);
  }, []);

  return (
    <div ref={root} className={`landing ${designFonts}`}>
      <nav className="nav" id="lnav" aria-label="Primary">
        <a className="logo" href="#story" aria-label="Celestara home">
          <LogoMark size={32} />
          Celestara
        </a>
        <div className="menu">
          <Link href="/guide">Readings</Link>
          <Link href="/guide#ask">AI Guide</Link>
          <Link href="/journal">Journal</Link>
          <Link href="/profile">Privacy</Link>
        </div>
        <div className="navr">
          <Link className="login" href="/profile">Log in</Link>
          <button className="talk" id="tour" type="button">
            Take the tour <i aria-hidden="true">›</i>
          </button>
        </div>
      </nav>

      <main>
        <section id="story" aria-label="Celestara introduction">
          <div className="stage" id="stage">
            <div className="cam" id="cam"><canvas id="cv" aria-hidden="true" /></div>
            <div className="shoot" aria-hidden="true" />
            <div id="plate" aria-hidden="true" />
            <div className="fog" id="fog" aria-hidden="true"><i className="f0" /><i className="f1" /></div>

            <div className="layer" id="L0">
              <div className="hero-copy" id="h0">
                <span className="chip">Vedic + Western astrology</span>
                <h1 className="big"><span className="ln"><span>Read the Sky <em>Both</em> Ways</span></span></h1>
              </div>
            </div>

            <div id="front" aria-hidden="true">
              <div className="orb jup" />
              <div className="orb sat" />
              <div className="orb mars" /><div className="orb moon" /><div className="orb merc" /><div className="orb sun" />
            </div>
            <div className="rock rk1" id="rk1" aria-hidden="true"><div className="bob" /></div>
            <div className="rock rk3" id="rk3" aria-hidden="true"><div className="bob" /></div>

            <div className="layer" id="L1">
              <div className="hud" id="hud">
                <span className="chip">Natal chart · sample</span>
                <div className="frame" />
                <div className="hudbody">
                  <div className="mw" dangerouslySetInnerHTML={{ __html: MINI_WHEEL }} />
                  <pre>{"LAT  18.9756° N\nLON  72.8258° E\nAYANAMSA  LAHIRI\nASC  ARI 12° (sample)"}</pre>
                </div>
              </div>
              <p className="cap" id="cap">Calculated first.<br />Interpreted second.<br />Decided by you.</p>
              <div className="hint" id="hint">Scroll to enter <i aria-hidden="true" /></div>
            </div>

            <div className="layer" id="L2">
              <div className="vision" id="vision">
                <span className="chip" id="vChip">Our philosophy</span>
                <h2 id="vH">The system calculates.<br />The AI interprets.<br />The user decides.</h2>
                <p id="vP">Accurate underneath, understandable in the middle,<br />immersive on the surface.</p>
              </div>
            </div>

            <div className="chart" id="chart" aria-hidden="true"><div className="glow" /><div id="chartSvg" /></div>

            <div className="layer" id="L3">
              <p className="acct" id="acct">Two traditions, one moment of birth. Swiss Ephemeris calculations place every planet in the Vedic sidereal zodiac and the Western tropical zodiac, so you can see not only how the two differ, but why.</p>
              <Link className="hs ic-dasha" href="/chart?lens=dasha" style={{ left: "57%", top: "33%" }}><span className="dot" /><span><span className="lab">Vimshottari Dasha</span><em className="mono">Jupiter · Saturn (sample)</em><Mini kind="dasha" /></span></Link>
              <Link className="hs ic-transit" href="/chart?lens=transit" style={{ left: "80%", top: "37%" }}><span className="dot" /><span><span className="lab">Gochar transit</span><em className="mono">Saturn · 11th bhava (sample)</em><Mini kind="transit" /></span></Link>
              <Link className="hs ic-moon" href="/chart?lens=vedic&body=Moon" style={{ left: "58%", top: "63%" }}><span className="dot" /><span><span className="lab">Moon · Nakshatra</span><em className="mono">Read from your chart</em><Mini kind="moon" /></span></Link>
              <Link className="hs ic-compare" href="/chart?lens=compare" style={{ left: "81%", top: "72%" }}><span className="dot" /><span><span className="lab">Compare</span><em className="mono">Tropical − ayanamsa = sidereal</em><Mini kind="compare" /></span></Link>
            </div>

            <div className="layer" id="L4">
              <h3 className="cred" id="cred" style={{ fontWeight: 400 }}><span className="chip">✕ Chart 01 · Sample</span>Accurate underneath, understandable in the middle</h3>
              <div className="card" id="card">
                <h4>Lahiri ayanamsa:<br />why the two zodiacs differ</h4>
                <div className="note">Gap between tropical and sidereal · approx.</div>
                <div className="num"><span id="num">24.2</span><small>degrees</small></div>
                <span className="chip tagc">+0.014° / yr</span>
                <svg viewBox="0 0 220 70" role="img" aria-label="Lahiri ayanamsa growing from about 22.5 degrees in 1900 to 24.6 degrees in 2050">
                  <line x1="0" y1="60" x2="214" y2="60" stroke="rgba(255,255,255,.22)" strokeWidth="1" />
                  <line x1="0" y1="35" x2="214" y2="35" stroke="rgba(255,255,255,.12)" strokeWidth="1" />
                  <polyline id="spark" fill="none" stroke="#f4d27a" strokeWidth="1.6" points="0,58.6 35.7,50.7 71.3,42.9 107,34.9 142.7,27 179.8,18.8 214,11.1" />
                  <circle cx="71.3" cy="42.9" r="2.4" fill="#fff" /><circle cx="142.7" cy="27" r="2.4" fill="#fff" />
                  <circle cx="179.8" cy="18.8" r="3.6" fill="#f4d27a" />
                </svg>
                <div className="foot"><span>1900</span><span>1950</span><span>2000</span><span>2050</span></div>
              </div>
              <div className="feats" id="feats">
                <Link className="feat" href="/chart">Vedic D1 / Rashi chart <span aria-hidden="true">→</span></Link>
                <Link className="feat" href="/chart">Western natal chart and aspects <span aria-hidden="true">→</span></Link>
                <Link className="feat" href="/chart">Compare: why they differ <span aria-hidden="true">→</span></Link>
                <Link className="feat" href="/chart">Vimshottari Dasha and Gochar transits <span aria-hidden="true">→</span></Link>
                <Link className="feat" href="/guide#ask">AI Guide grounded in calculated facts <span aria-hidden="true">→</span></Link>
              </div>
            </div>
            <div className="prog" aria-hidden="true"><i id="prog" /></div>
          </div>
        </section>

        <section id="sol" aria-labelledby="solH">
          <div className="sh">
            <div><span className="chip">What is inside</span><h2 id="solH">Explore the chart, then ask what it means</h2></div>
            <p>Celestara calculates both traditions first. The AI Guide then interprets only what was calculated, and shows its working. You choose what to keep.</p>
          </div>
          <div className="cards" id="cards">
            <article className="sc"><div className="bg bg1" /><div className="ov" /><div className="top"><span>[Readings]</span><span className="go" aria-hidden="true">→</span></div><div className="bot"><h3><Link href="/guide">Daily, weekly and monthly readings</Link></h3><p>Birth chart, career, love, relationships or growth, built from real transits and never from a template.</p></div></article>
            <article className="sc"><div className="bg bg2" /><div className="ov" /><div className="top"><span>[AI Guide]</span><span className="go" aria-hidden="true">→</span></div><div className="bot"><h3><Link href="/guide#ask">A guide that shows its working</Link></h3><p>Every answer lists the calculated facts, the traditional knowledge and the personal context behind it.</p></div></article>
            <article className="sc"><div className="bg bg3" /><div className="ov" /><div className="top"><span>[Journal and privacy]</span><span className="go" aria-hidden="true">→</span></div><div className="bot"><h3><Link href="/journal">Reflect freely, delete completely</Link></h3><p>Keep a journal, choose what the guide remembers, and erase everything with one confirmed action.</p></div></article>
          </div>
          <div className="stats" id="stats">
            <div><b data-to="2">2</b><span>Zodiac systems</span></div>
            <div><b data-to="9">9</b><span>Grahas tracked</span></div>
            <div><b data-to="120">120</b><span>Years in the Dasha cycle</span></div>
            <div><b data-to="12">12</b><span>Rashis and houses</span></div>
          </div>
        </section>
      </main>

      <footer>
        <div className="fin">
          <p>Celestara treats astrology as an interpretive and traditional framework, not scientifically validated prediction. Readings are for reflection and are not medical, legal or financial advice. The chart on this page is an illustration, not a real person&apos;s chart.</p>
          <div className="acts">
            <Link className="cta" href="/chart">Start with your birth chart <span aria-hidden="true">→</span></Link>
            <button className="replay" id="replay" type="button">Replay the fly-in <span aria-hidden="true">↑</span></button>
          </div>
        </div>
      </footer>
    </div>
  );
}
