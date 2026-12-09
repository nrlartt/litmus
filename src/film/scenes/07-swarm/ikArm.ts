export interface Point2D {
  x: number
  y: number
}

export interface ArmPose {
  base: Point2D
  elbow: Point2D
  wrist: Point2D
  tip: Point2D
  gripperAngleRad: number
}

/**
 * Analytic 2-bone IK solver (L1=180, L2=140) with a 3rd wrist-to-gripper extension (L3=90).
 * Given a base pivot and a desired tip target, aims the wrist toward the target from
 * L3 back along the base-to-target vector (or smoothly clamped to reach L1+L2+L3),
 * then solves the exact elbow hinge for segments L1 and L2.
 */
export function solveThreeSegmentArm(
  base: Point2D,
  target: Point2D,
  bendSign: 1 | -1,
  L1 = 180,
  L2 = 140,
  L3 = 90,
): ArmPose {
  const dx = target.x - base.x
  const dy = target.y - base.y
  const totalDist = Math.hypot(dx, dy) || 1
  const dirAngle = Math.atan2(dy, dx)

  // Place wrist L3 back from clamped tip toward base so forearm points cleanly at target
  const maxReach = L1 + L2 + L3 - 4
  const minReach = Math.abs(L1 - L2) + L3 * 0.4 + 4
  const clampedTipDist = Math.max(minReach, Math.min(maxReach, totalDist))
  const tip: Point2D = {
    x: base.x + Math.cos(dirAngle) * clampedTipDist,
    y: base.y + Math.sin(dirAngle) * clampedTipDist,
  }

  const wrist: Point2D = {
    x: tip.x - Math.cos(dirAngle) * L3,
    y: tip.y - Math.sin(dirAngle) * L3,
  }

  // Solve 2-bone IK from base to wrist with lengths L1, L2
  const wx = wrist.x - base.x
  const wy = wrist.y - base.y
  const rawWDist = Math.hypot(wx, wy) || 1
  const wDist = Math.max(Math.abs(L1 - L2) + 2, Math.min(L1 + L2 - 2, rawWDist))
  const baseToWristAngle = Math.atan2(wy, wx)

  const cosAlpha =
    (L1 * L1 + wDist * wDist - L2 * L2) / (2 * L1 * wDist)
  const clampedCos = Math.max(-1, Math.min(1, cosAlpha))
  const alpha = Math.acos(clampedCos) * bendSign

  const shoulderAngle = baseToWristAngle + alpha
  const elbow: Point2D = {
    x: base.x + Math.cos(shoulderAngle) * L1,
    y: base.y + Math.sin(shoulderAngle) * L1,
  }

  const gripperAngleRad = Math.atan2(tip.y - wrist.y, tip.x - wrist.x)

  return {
    base,
    elbow,
    wrist,
    tip,
    gripperAngleRad,
  }
}
