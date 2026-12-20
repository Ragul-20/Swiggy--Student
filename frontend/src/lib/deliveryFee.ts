import type { DeliveryBatch } from '../types/swiggy.ts';

/** Compute equal delivery charge per student for a slot batch. */
export function computeSplitDeliveryFee(baseFee: number, participantCount: number): number {
  const safeBase = Math.max(0, Math.round(baseFee));
  if (safeBase === 0) return 0;
  const count = Math.max(1, Math.round(participantCount));
  return Math.max(1, Math.round(safeBase / count));
}

/** Preview projected split delivery fee and savings for a given delivery slot. */
export function previewSlotSplitPricing(params: {
  slotId: string;
  campusBatches: DeliveryBatch[];
  baseFee: number;
}): {
  openBatch: DeliveryBatch | null;
  existingStudents: number;
  projectedStudents: number;
  alreadyInOpenBatch: boolean;
  deliveryFee: number;
  savings: number;
} {
  const { slotId, campusBatches, baseFee } = params;
  const slotBatches = campusBatches
    .filter((b) => b.deliverySlotId === slotId)
    .sort((a, b) => b.batchNumber - a.batchNumber);
  const openBatch =
    slotBatches.find((b) => b.status === 'OPEN' && b.orderCount < (b.maxCapacity || 10)) || null;

  if (!openBatch) {
    return {
      openBatch: null,
      existingStudents: 0,
      projectedStudents: 1,
      alreadyInOpenBatch: false,
      deliveryFee: baseFee,
      savings: 0,
    };
  }

  const existingStudents = Math.max(
    openBatch.participantCount ?? (openBatch.orderCount > 0 ? 1 : 0),
    0
  );
  const alreadyInOpenBatch = Boolean(openBatch.includesCurrentUser);
  const projectedStudents = alreadyInOpenBatch
    ? Math.max(1, existingStudents)
    : existingStudents + 1;
  const deliveryFee = alreadyInOpenBatch
    ? 0
    : computeSplitDeliveryFee(baseFee, projectedStudents);
  const savings = Math.max(0, baseFee - computeSplitDeliveryFee(baseFee, projectedStudents));

  return {
    openBatch,
    existingStudents,
    projectedStudents,
    alreadyInOpenBatch,
    deliveryFee,
    savings,
  };
}
