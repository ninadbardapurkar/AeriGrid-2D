import React from 'react';
import { getDeterministicCharVector } from '../engine/gridMotion';

export interface AssembleTextProps {
  text: string;
  replayKey?: number;
  className?: string;
}

export const AssembleText: React.FC<AssembleTextProps> = ({
  text,
  replayKey = 0,
  className = '',
}) => {
  const words = text.split(' ');
  let globalIndex = 0;

  return (
    <span aria-label={text} className={className}>
      {words.map((word, wordIdx) => {
        const chars = Array.from(word);
        return (
          <React.Fragment key={`${replayKey}-w-${wordIdx}`}>
            <span className="inline-block whitespace-nowrap">
              {chars.map((ch, charIdx) => {
                const vec = getDeterministicCharVector(globalIndex);
                globalIndex += 1;
                return (
                  <span
                    key={`${replayKey}-c-${wordIdx}-${charIdx}`}
                    aria-hidden="true"
                    className="assemble-char"
                    style={
                      {
                        '--char-dx': `${vec.dx}px`,
                        '--char-dy': `${vec.dy}px`,
                        '--char-delay': `${vec.delayMs}ms`,
                      } as React.CSSProperties
                    }
                  >
                    {ch}
                  </span>
                );
              })}
            </span>
            {wordIdx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        );
      })}
    </span>
  );
};
