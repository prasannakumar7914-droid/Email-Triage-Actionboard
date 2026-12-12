import React, { useEffect, useState } from 'react';

interface AnimatedHeadingProps {
  text: string;
  initialDelay?: number;
  charDelay?: number;
  charDuration?: number;
  className?: string;
}

export function AnimatedHeading({
  text,
  initialDelay = 200,
  charDelay = 30,
  charDuration = 500,
  className = '',
}: AnimatedHeadingProps) {
  const [triggered, setTriggered] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTriggered(true);
    }, initialDelay);

    return () => window.clearTimeout(timer);
  }, [initialDelay]);

  const lines = text.split('\n');

  return (
    <h1 className={className} style={{ letterSpacing: '-0.04em' }}>
      {lines.map((line, lineIndex) => {
        const chars = Array.from(line);
        const lineLength = chars.length;

        return (
          <span key={lineIndex} className="block">
            {chars.map((char, charIndex) => {
              const delayMs = lineIndex * lineLength * charDelay + charIndex * charDelay;

              return (
                <span
                  key={`${lineIndex}-${charIndex}`}
                  className="inline-block will-change-transform"
                  style={{
                    opacity: triggered ? 1 : 0,
                    transform: triggered ? 'translateX(0)' : 'translateX(-18px)',
                    transitionProperty: 'opacity, transform',
                    transitionDuration: `${charDuration}ms`,
                    transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
                    transitionDelay: `${delayMs}ms`,
                  }}
                >
                  {char === ' ' ? '\u00A0' : char}
                </span>
              );
            })}
          </span>
        );
      })}
    </h1>
  );
}
