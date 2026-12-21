import { DroneComponent, FrameArm, Point2D } from './types';

/**
 * Computes the resting visual angle (radians in world +Y-up coordinates) for a motor's propeller.
 * Defaults to armAngleDeg + 65° so blades cross booms cleanly and never hide behind arms.
 */
export function getEffectivePropAngleRad(
  motor: DroneComponent,
  arms: FrameArm[]
): number {
  if (motor.propAngleDeg !== undefined && Number.isFinite(motor.propAngleDeg)) {
    return (motor.propAngleDeg * Math.PI) / 180;
  }
  const linkedArm = arms.find((a) => a.motorId === motor.id);
  let armAngleRad = 0;
  if (linkedArm) {
    armAngleRad = Math.atan2(
      linkedArm.endY - linkedArm.startY,
      linkedArm.endX - linkedArm.startX
    );
  } else if (Math.hypot(motor.x, motor.y) > 1e-3) {
    armAngleRad = Math.atan2(motor.y, motor.x);
  }
  return armAngleRad + (65 * Math.PI) / 180;
}

/**
 * Returns the world mm positions of the propeller's blade tips.
 */
export function getPropTipPositionsMm(
  motor: DroneComponent,
  arms: FrameArm[]
): Point2D[] {
  const r = (motor.propDiameterMm ?? 0) / 2;
  if (r <= 0) return [];
  const baseAngle = getEffectivePropAngleRad(motor, arms);
  const blades = motor.propBlades === 3 ? 3 : 2;
  const tips: Point2D[] = [];
  for (let i = 0; i < blades; i++) {
    const a = baseAngle + (i * 2 * Math.PI) / blades;
    tips.push({
      x: motor.x + r * Math.cos(a),
      y: motor.y + r * Math.sin(a),
    });
  }
  return tips;
}

/**
 * Returns the half-width (mm) of a tapered CAD propeller blade at radial distance `along` (mm).
 */
export function getBladeHalfWidthMm(alongMm: number, radiusMm: number): number {
  if (radiusMm <= 0) return 0;
  const t = Math.max(0, Math.min(1, alongMm / radiusMm));
  // Tapered profile: narrow at hub (0.06r), widest at ~45% span (0.13r), rounded tip (0.045r)
  const profile =
    t < 0.45
      ? 0.06 + (0.07 * t) / 0.45
      : 0.13 - (0.085 * (t - 0.45)) / 0.55;
  return Math.max(3.5, radiusMm * profile);
}

/**
 * Non-blocking propeller hit-test in world mm:
 * Returns true ONLY if the pointer lands on a rendered blade polygon (outside the r <= 14mm motor bell)
 * OR within ±6px of the outer dashed sweep circumference.
 * Empty interior air between blades returns false so underlying arms/baseplate clicks are never blocked.
 */
export function hitTestPropellerMm(
  motor: DroneComponent,
  arms: FrameArm[],
  worldPt: Point2D,
  zoom: number
): boolean {
  if (motor.propellerAttached === false) return false;
  const r = (motor.propDiameterMm ?? 0) / 2;
  if (r <= 0) return false;

  const dx = worldPt.x - motor.x;
  const dy = worldPt.y - motor.y;
  const dist = Math.hypot(dx, dy);

  // Exclude central motor bell so dragging/selecting the motor itself still works normally
  if (dist <= 14) return false;

  // Hit 1: Within ±6px of outer dashed sweep circumference
  if (Math.abs(dist - r) * zoom <= 6) {
    return true;
  }

  // Hit 2: Inside any rendered blade polygon
  if (dist > r) return false;

  const baseAngle = getEffectivePropAngleRad(motor, arms);
  const blades = motor.propBlades === 3 ? 3 : 2;
  for (let i = 0; i < blades; i++) {
    const a = baseAngle + (i * 2 * Math.PI) / blades;
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const along = dx * cos + dy * sin;
    const perp = -dx * sin + dy * cos;
    if (along >= 14 && along <= r) {
      const halfW = getBladeHalfWidthMm(along, r);
      if (Math.abs(perp) <= halfW + 2 / Math.max(0.2, zoom)) {
        return true;
      }
    }
  }

  return false;
}
