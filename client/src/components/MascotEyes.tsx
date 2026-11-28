import { useEffect, useState } from 'react';

type Expression = 'neutral' | 'sleepy' | 'happy' | 'surprised' | 'curious';
export function MascotEyes({ size = 'md', expression = 'neutral', interactive = true, animated = true }: {
  size?: 'sm' | 'md' | 'lg'; expression?: Expression; interactive?: boolean; animated?: boolean;
}) {
  const [look, setLook] = useState({ x: 0, y: 0 });
  useEffect(() => {
    if (!interactive) return;
    const move = (event: MouseEvent) => {
      const x = (event.clientX / window.innerWidth - 0.5) * 2;
      const y = (event.clientY / window.innerHeight - 0.5) * 2;
      setLook({ x: Math.max(-2, Math.min(2, x * 1.6)), y: Math.max(-1.5, Math.min(1.5, y * 1.2)) });
    };
    window.addEventListener('mousemove', move);
    return () => window.removeEventListener('mousemove', move);
  }, [interactive]);

  const isSleepy = expression === 'sleepy';
  const isHappy = expression === 'happy';
  const isSurprised = expression === 'surprised';
  const pupilX = expression === 'curious' ? 6.34 + look.x : look.x;
  const basePupilY = isSleepy ? 5.28 : isHappy ? -2.12 : expression === 'curious' ? -5.28 : isSurprised ? 0 : -3.02;
  const pupilY = basePupilY + look.y;
  const eyeRadius = isSurprised ? 22.56 : 21.12;
  const pupilRadius = isSurprised ? 7.22 : isSleepy || isHappy || expression === 'curious' ? 10.98 : 9.05;
  const highlightOffset = isSurprised ? 2.17 : 3.29;
  return <svg className={`mascot-eyes mascot-${size} ${animated ? 'mascot-animated' : ''}`} viewBox="0 0 96 60" role="img" aria-label={`Mascotte Votì: ${expression}`}>
    {(isHappy || expression === 'curious') && <g className="mascot-lashes" stroke="#302B2A" strokeWidth="2.1" strokeLinecap="round"><path d="M14 10L11 5 M26 7V1 M38 10L41 5 M58 10L55 5 M70 7V1 M82 10L85 5" /></g>}
    <circle cx="25.92" cy="32.74" r={eyeRadius} fill="#fff" stroke="#302B2A" strokeWidth={isSurprised ? 3.61 : 3.38}/>
    <circle cx="70.08" cy="32.74" r={eyeRadius} fill="#fff" stroke="#302B2A" strokeWidth={isSurprised ? 3.61 : 3.38}/>
    <g className={isSleepy ? 'sleepy-pupils' : ''}>
      <circle cx={25.92 + pupilX} cy={32.74 + pupilY} r={pupilRadius} fill="#302B2A" />
      <circle cx={70.08 + pupilX} cy={32.74 + pupilY} r={pupilRadius} fill="#302B2A" />
      <circle cx={25.92 + pupilX - highlightOffset} cy={32.74 + pupilY - highlightOffset} r={highlightOffset} fill="#fff" />
      <circle cx={70.08 + pupilX - highlightOffset} cy={32.74 + pupilY - highlightOffset} r={highlightOffset} fill="#fff" />
    </g>
    {isSurprised && <g stroke="#302B2A" strokeWidth="2.26" strokeLinecap="round"><path d="M13 9L10 3 M26 6V-1 M39 9L42 3 M57 9L54 3 M70 6V-1 M83 9L86 3" /></g>}
    {isSleepy && <path d="M5 29.5H46 M50 29.5H91" stroke="#302B2A" strokeWidth="3.2" strokeLinecap="round" />}
    {animated && <g className="blink-layer"><circle cx="25.92" cy="32.74" r={eyeRadius} fill="#fff" stroke="#302B2A" strokeWidth={isSurprised ? 3.61 : 3.38}/><circle cx="70.08" cy="32.74" r={eyeRadius} fill="#fff" stroke="#302B2A" strokeWidth={isSurprised ? 3.61 : 3.38}/></g>}
    {isHappy && <path d="M38.98 51.68 A9.6 4.8 0 0 0 57.02 51.68" fill="none" stroke="#302B2A" strokeWidth="2.88" strokeLinecap="round" />}
  </svg>;
}

export function Mascot({ expression = 'neutral', size = 'md', message, className = '' }: {
  expression?: Expression; size?: 'sm' | 'md' | 'lg'; message?: string; className?: string;
}) {
  return <div className={`mascot-wrap ${className}`}>
    <MascotEyes size={size} expression={expression} />
    {message && <span className="mascot-bubble">{message}</span>}
  </div>;
}
