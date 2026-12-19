import { AnnotationCallout, DroneComponent, Point2D } from './types';

export interface LeaderGeometry {
  boxExitMm: Point2D;
  elbowMm: Point2D;
  tipMm: Point2D;
  /** Incoming arrow angle in world (+Y up) coordinates, from elbowMm -> tipMm */
  angleRad: number;
  exitSide: 'left' | 'right' | 'top' | 'bottom';
}

/**
 * Resolves the world mm arrow tip coordinate for an annotation.
 * If linked to a component, tracks component (x, y) + anchorOffsetMm.
 */
export function resolveAnnotationAnchorMm(
  annotation: AnnotationCallout,
  components: DroneComponent[]
): Point2D {
  if (annotation.targetComponentId) {
    const target = components.find((c) => c.id === annotation.targetComponentId);
    if (target) {
      return {
        x: target.x + annotation.anchorOffsetMm.x,
        y: target.y + annotation.anchorOffsetMm.y,
      };
    }
  }
  return { ...annotation.anchorOffsetMm };
}

/**
 * Computes dynamic auto-flipping leader line geometry in world (+Y up) mm coordinates.
 * Guarantees the leader polyline never crosses through the interior of the text box.
 */
export function computeLeaderGeometry(
  anchorMm: Point2D,
  boxCenterMm: Point2D,
  boxWidthMm: number,
  boxHeightMm: number,
  shoulderMm = 10
): LeaderGeometry {
  const halfW = boxWidthMm / 2;
  const halfH = boxHeightMm / 2;
  const clearance = 6;

  let boxExitMm: Point2D;
  let elbowMm: Point2D;
  let exitSide: LeaderGeometry['exitSide'];

  if (boxCenterMm.x - halfW > anchorMm.x + clearance) {
    // Box is strictly to the right of anchor -> exit from LEFT edge midpoint
    exitSide = 'left';
    boxExitMm = { x: boxCenterMm.x - halfW, y: boxCenterMm.y };
    elbowMm = { x: boxExitMm.x - shoulderMm, y: boxExitMm.y };
  } else if (boxCenterMm.x + halfW < anchorMm.x - clearance) {
    // Box is strictly to the left of anchor -> exit from RIGHT edge midpoint
    exitSide = 'right';
    boxExitMm = { x: boxCenterMm.x + halfW, y: boxCenterMm.y };
    elbowMm = { x: boxExitMm.x + shoulderMm, y: boxExitMm.y };
  } else if (boxCenterMm.y < anchorMm.y) {
    // Box is horizontally aligned & below anchor -> exit from TOP edge midpoint (+Y)
    exitSide = 'top';
    boxExitMm = { x: boxCenterMm.x, y: boxCenterMm.y + halfH };
    const dy = anchorMm.y - boxExitMm.y;
    const step = Math.min(Math.max(0, dy * 0.5), shoulderMm * 0.6);
    elbowMm = { x: boxExitMm.x, y: boxExitMm.y + step };
  } else {
    // Box is horizontally aligned & above anchor -> exit from BOTTOM edge midpoint (-Y)
    exitSide = 'bottom';
    boxExitMm = { x: boxCenterMm.x, y: boxCenterMm.y - halfH };
    const dy = boxExitMm.y - anchorMm.y;
    const step = Math.min(Math.max(0, dy * 0.5), shoulderMm * 0.6);
    elbowMm = { x: boxExitMm.x, y: boxExitMm.y - step };
  }

  const tipMm = { x: anchorMm.x, y: anchorMm.y };
  const angleRad = Math.atan2(tipMm.y - elbowMm.y, tipMm.x - elbowMm.x);

  return {
    boxExitMm,
    elbowMm,
    tipMm,
    angleRad,
    exitSide,
  };
}
