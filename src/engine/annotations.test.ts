import { describe, expect, it } from 'vitest';
import { computeLeaderGeometry, resolveAnnotationAnchorMm } from './annotations';
import { AnnotationCallout, DroneComponent, Point2D } from './types';

function segmentIntersectsBoxInterior(
  p1: Point2D,
  p2: Point2D,
  boxCenter: Point2D,
  w: number,
  h: number
): boolean {
  const minX = boxCenter.x - w / 2 + 0.5;
  const maxX = boxCenter.x + w / 2 - 0.5;
  const minY = boxCenter.y - h / 2 + 0.5;
  const maxY = boxCenter.y + h / 2 - 0.5;
  if (minX >= maxX || minY >= maxY) return false;

  const steps = 20;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = p1.x + (p2.x - p1.x) * t;
    const y = p1.y + (p2.y - p1.y) * t;
    if (x > minX && x < maxX && y > minY && y < maxY) {
      return true;
    }
  }
  return false;
}

describe('Annotation Leader-Routing Geometry', () => {
  const boxW = 60;
  const boxH = 20;

  it('exits LEFT edge when box is right of anchor, and flips to RIGHT edge when dragged left', () => {
    const anchor = { x: 0, y: 0 };

    // Box to the right of anchor
    const rightBox = { x: 80, y: 20 };
    const leftExit = computeLeaderGeometry(anchor, rightBox, boxW, boxH);
    expect(leftExit.exitSide).toBe('left');
    expect(leftExit.boxExitMm.x).toBeCloseTo(rightBox.x - boxW / 2, 4);
    expect(leftExit.elbowMm.x).toBeLessThan(leftExit.boxExitMm.x);
    expect(
      segmentIntersectsBoxInterior(leftExit.boxExitMm, leftExit.elbowMm, rightBox, boxW, boxH)
    ).toBe(false);
    expect(
      segmentIntersectsBoxInterior(leftExit.elbowMm, leftExit.tipMm, rightBox, boxW, boxH)
    ).toBe(false);

    // Drag box to the left of anchor
    const leftBox = { x: -80, y: 20 };
    const rightExit = computeLeaderGeometry(anchor, leftBox, boxW, boxH);
    expect(rightExit.exitSide).toBe('right');
    expect(rightExit.boxExitMm.x).toBeCloseTo(leftBox.x + boxW / 2, 4);
    expect(rightExit.elbowMm.x).toBeGreaterThan(rightExit.boxExitMm.x);
    expect(
      segmentIntersectsBoxInterior(rightExit.boxExitMm, rightExit.elbowMm, leftBox, boxW, boxH)
    ).toBe(false);
    expect(
      segmentIntersectsBoxInterior(rightExit.elbowMm, rightExit.tipMm, leftBox, boxW, boxH)
    ).toBe(false);
  });

  it('switches to TOP/BOTTOM edge when horizontally aligned with anchor without crossing interior', () => {
    const anchor = { x: 0, y: 0 };

    // Box below anchor
    const belowBox = { x: 5, y: -40 };
    const topExit = computeLeaderGeometry(anchor, belowBox, boxW, boxH);
    expect(topExit.exitSide).toBe('top');
    expect(topExit.boxExitMm.y).toBeCloseTo(belowBox.y + boxH / 2, 4);
    expect(
      segmentIntersectsBoxInterior(topExit.elbowMm, topExit.tipMm, belowBox, boxW, boxH)
    ).toBe(false);

    // Box above anchor
    const aboveBox = { x: -5, y: 40 };
    const botExit = computeLeaderGeometry(anchor, aboveBox, boxW, boxH);
    expect(botExit.exitSide).toBe('bottom');
    expect(botExit.boxExitMm.y).toBeCloseTo(aboveBox.y - boxH / 2, 4);
    expect(
      segmentIntersectsBoxInterior(botExit.elbowMm, botExit.tipMm, aboveBox, boxW, boxH)
    ).toBe(false);
  });

  it('tracks attached component movement while preserving text box position', () => {
    const comp: DroneComponent = {
      id: 'm1',
      name: 'M1 Motor',
      category: 'motor',
      x: 100,
      y: 50,
      z: 70,
      rotationDeg: 0,
      widthMm: 28,
      lengthMm: 28,
      heightMm: 26,
      massG: 60,
    };
    const ann: AnnotationCallout = {
      id: 'ann-1',
      text: 'M1 MOTOR',
      targetComponentId: 'm1',
      anchorOffsetMm: { x: 5, y: -3 },
      boxPosMm: { x: 160, y: 90 },
      arrowStyle: 'arrow',
    };

    const a1 = resolveAnnotationAnchorMm(ann, [comp]);
    expect(a1.x).toBeCloseTo(105, 4);
    expect(a1.y).toBeCloseTo(47, 4);

    // Move component by (+25, -15)
    const movedComp = { ...comp, x: 125, y: 35 };
    const a2 = resolveAnnotationAnchorMm(ann, [movedComp]);
    expect(a2.x).toBeCloseTo(130, 4);
    expect(a2.y).toBeCloseTo(32, 4);
    expect(ann.boxPosMm).toEqual({ x: 160, y: 90 });
  });
});
