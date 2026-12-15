/**
 * Pure electrical calculations for VoltCraft.
 *
 * These functions provide estimates, not installation certification.
 * Cable ampacity depends on installation method, insulation, ambient
 * temperature, bundling and applicable standards; it must be supplied
 * as a verified limit rather than guessed from conductor cross-section.
 */

export type BatteryPackInput = {
  cellVoltage: number;
  cellCapacityAh: number;
  series: number;
  parallel: number;
  maxDischargeC?: number;
  usableDepthOfDischarge?: number;
};

export type BatteryPackResult = {
  nominalVoltage: number;
  capacityAh: number;
  energyWh: number;
  usableEnergyWh: number;
  totalCells: number;
};

export type CableInput = {
  currentA: number;
  oneWayLengthM: number;
  crossSectionMm2: number;
  voltageV: number;
  maxDropPercent?: number;
  conductor?: "copper" | "aluminium";
  maxAmpacityA?: number;
};

export type CableResult = {
  loopResistanceOhm: number;
  voltageDropV: number;
  voltageDropPercent: number;
  meetsVoltageDrop: boolean;
  meetsAmpacity: boolean | null;
  estimatedLossW: number;
};

export type ConverterInput = {
  outputPowerW: number;
  inputVoltageV: number;
  efficiencyPercent: number;
  outputVoltageV: number;
  maxInputCurrentA?: number;
  maxOutputCurrentA?: number;
};

const finitePositive = (value: number, name: string): void => {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a finite number greater than zero`);
  }
};

const finiteResult = (value: number, name: string): number => {
  if (!Number.isFinite(value)) {
    throw new RangeError(`${name} produced a non-finite result`);
  }
  return value;
};

const safeIntegerResult = (value: number, name: string): number => {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name} must be a safe integer`);
  }
  return value;
};

const clampPercent = (value: number, name: string): void => {
  if (!Number.isFinite(value) || value <= 0 || value > 100) {
    throw new RangeError(`${name} must be greater than 0 and at most 100`);
  }
};

export function calculateLoadCurrent(
  powerW: number,
  voltageV: number,
  efficiencyPercent = 100,
): number {
  if (!Number.isFinite(powerW) || powerW < 0) {
    throw new RangeError("powerW must be a finite number greater than or equal to zero");
  }
  finitePositive(voltageV, "voltageV");
  clampPercent(efficiencyPercent, "efficiencyPercent");
  return finiteResult(powerW / (voltageV * (efficiencyPercent / 100)), "load current");
}

export function calculateBatteryPack(input: BatteryPackInput): BatteryPackResult {
  finitePositive(input.cellVoltage, "cellVoltage");
  finitePositive(input.cellCapacityAh, "cellCapacityAh");
  finitePositive(input.series, "series");
  finitePositive(input.parallel, "parallel");
  if (!Number.isSafeInteger(input.series) || !Number.isSafeInteger(input.parallel)) {
    throw new RangeError("series and parallel must be safe integers");
  }
  const dod = input.usableDepthOfDischarge ?? 80;
  clampPercent(dod, "usableDepthOfDischarge");

  const nominalVoltage = input.cellVoltage * input.series;
  const capacityAh = input.cellCapacityAh * input.parallel;
  const energyWh = finiteResult(nominalVoltage * capacityAh, "battery energy");
  const usableEnergyWh = finiteResult(energyWh * (dod / 100), "usable battery energy");
  const totalCells = safeIntegerResult(input.series * input.parallel, "total cell count");
  return {
    nominalVoltage,
    capacityAh,
    energyWh,
    usableEnergyWh,
    totalCells,
  };
}

export function calculateCable(input: CableInput): CableResult {
  finitePositive(input.currentA, "currentA");
  finitePositive(input.oneWayLengthM, "oneWayLengthM");
  finitePositive(input.crossSectionMm2, "crossSectionMm2");
  finitePositive(input.voltageV, "voltageV");
  const maxDrop = input.maxDropPercent ?? 3;
  clampPercent(maxDrop, "maxDropPercent");

  // Resistivity at approximately 20°C: ohm·mm²/m.
  const resistivity = input.conductor === "aluminium" ? 0.0282 : 0.0175;
  const loopResistanceOhm = (2 * input.oneWayLengthM * resistivity) / input.crossSectionMm2;
  const voltageDropV = input.currentA * loopResistanceOhm;
  const voltageDropPercent = (voltageDropV / input.voltageV) * 100;
  const hasAmpacityLimit = input.maxAmpacityA !== undefined;
  if (hasAmpacityLimit) finitePositive(input.maxAmpacityA as number, "maxAmpacityA");

  const estimatedLossW = finiteResult(input.currentA * input.currentA * loopResistanceOhm, "cable power loss");
  finiteResult(loopResistanceOhm, "cable loop resistance");
  finiteResult(voltageDropV, "cable voltage drop");
  finiteResult(voltageDropPercent, "cable voltage drop percentage");
  return {
    loopResistanceOhm,
    voltageDropV,
    voltageDropPercent,
    meetsVoltageDrop: voltageDropPercent <= maxDrop,
    meetsAmpacity: hasAmpacityLimit ? input.currentA <= (input.maxAmpacityA as number) : null,
    estimatedLossW,
  };
}

export function calculateFuseRange(
  currentA: number,
  equipmentMaxFuseA?: number,
  cableAmpacityA?: number,
) {
  finitePositive(currentA, "currentA");
  if (equipmentMaxFuseA !== undefined) finitePositive(equipmentMaxFuseA, "equipmentMaxFuseA");
  if (cableAmpacityA !== undefined) finitePositive(cableAmpacityA, "cableAmpacityA");

  const designCurrentA = finiteResult(currentA * 1.25, "fuse design current");
  const standardRatings = [1, 2, 3, 5, 7.5, 10, 15, 20, 25, 30, 40, 50, 60, 70, 80, 100, 125, 150, 175, 200, 250, 300, 400, 500];
  const minimumStandardRatingA = standardRatings.find((rating) => rating >= designCurrentA) ?? null;
  const limits = [equipmentMaxFuseA, cableAmpacityA].filter((value): value is number => value !== undefined);
  const maximumPermittedRatingA = limits.length > 0 ? Math.min(...limits) : null;
  const exceedsKnownLimit = minimumStandardRatingA !== null &&
    maximumPermittedRatingA !== null &&
    minimumStandardRatingA > maximumPermittedRatingA;

  return {
    designCurrentA,
    minimumStandardRatingA,
    maximumPermittedRatingA,
    compatible: minimumStandardRatingA === null || exceedsKnownLimit
      ? false
      : cableAmpacityA === undefined
        ? null
        : true,
    ampacityVerified: cableAmpacityA !== undefined,
    warning: "Pré-dimensionnement uniquement : le calibre final doit protéger le conducteur, respecter les prescriptions du fabricant et le pouvoir de coupure requis. Vérifier le courant de court-circuit et les normes applicables.",
  };
}

export function calculateBms(input: {
  series: number;
  parallel: number;
  loadCurrentA: number;
  cellMaxDischargeCurrentA?: number;
  cellMaxChargeCurrentA?: number;
  bmsContinuousCurrentA?: number;
  bmsPeakCurrentA?: number;
  peakDemandA?: number;
  bmsSeries?: number;
  packChemistry?: string;
  bmsChemistry?: string;
  chargeCurrentDemandA?: number;
  bmsMaxChargeCurrentA?: number;
  packMinVoltageV?: number;
  packMaxVoltageV?: number;
  bmsMinVoltageV?: number;
  bmsMaxVoltageV?: number;
}) {
  finitePositive(input.series, "series");
  finitePositive(input.parallel, "parallel");
  if (!Number.isSafeInteger(input.series) || !Number.isSafeInteger(input.parallel)) {
    throw new RangeError("series and parallel must be safe integers");
  }
  if (!Number.isFinite(input.loadCurrentA) || input.loadCurrentA < 0) {
    throw new RangeError("loadCurrentA must be a finite number greater than or equal to zero");
  }
  for (const [name, value] of Object.entries({
    cellMaxDischargeCurrentA: input.cellMaxDischargeCurrentA,
    cellMaxChargeCurrentA: input.cellMaxChargeCurrentA,
    bmsContinuousCurrentA: input.bmsContinuousCurrentA,
    bmsPeakCurrentA: input.bmsPeakCurrentA,
    peakDemandA: input.peakDemandA,
    bmsSeries: input.bmsSeries,
    chargeCurrentDemandA: input.chargeCurrentDemandA,
    bmsMaxChargeCurrentA: input.bmsMaxChargeCurrentA,
    packMinVoltageV: input.packMinVoltageV,
    packMaxVoltageV: input.packMaxVoltageV,
    bmsMinVoltageV: input.bmsMinVoltageV,
    bmsMaxVoltageV: input.bmsMaxVoltageV,
  })) {
    if (value !== undefined) finitePositive(value, name);
  }
  if (input.bmsSeries !== undefined && !Number.isSafeInteger(input.bmsSeries)) {
    throw new RangeError("bmsSeries must be a safe integer");
  }
  if (input.packMinVoltageV !== undefined && input.packMaxVoltageV !== undefined &&
      input.packMinVoltageV > input.packMaxVoltageV) {
    throw new RangeError("packMinVoltageV must not exceed packMaxVoltageV");
  }
  if (input.bmsMinVoltageV !== undefined && input.bmsMaxVoltageV !== undefined &&
      input.bmsMinVoltageV > input.bmsMaxVoltageV) {
    throw new RangeError("bmsMinVoltageV must not exceed bmsMaxVoltageV");
  }
  const cellGroupMaxCurrentA = input.cellMaxDischargeCurrentA === undefined
    ? null
    : input.cellMaxDischargeCurrentA * input.parallel;
  const cellGroupMaxChargeCurrentA = input.cellMaxChargeCurrentA === undefined
    ? null
    : finiteResult(input.cellMaxChargeCurrentA * input.parallel, "cell group maximum charge current");
  if (cellGroupMaxCurrentA !== null) finiteResult(cellGroupMaxCurrentA, "cell group maximum discharge current");
  const hasPackVoltageRange = input.packMinVoltageV !== undefined && input.packMaxVoltageV !== undefined;
  const hasBmsVoltageRange = input.bmsMinVoltageV !== undefined && input.bmsMaxVoltageV !== undefined;
  const withinCellContinuousLimit = cellGroupMaxCurrentA === null ? null : input.loadCurrentA <= cellGroupMaxCurrentA;
  const withinBmsContinuousLimit = input.bmsContinuousCurrentA === undefined ? null : input.loadCurrentA <= input.bmsContinuousCurrentA;
  const withinBmsPeakLimit = input.peakDemandA === undefined || input.bmsPeakCurrentA === undefined
    ? null
    : input.peakDemandA <= input.bmsPeakCurrentA;
  const withinCellChargeLimit = input.chargeCurrentDemandA === undefined || cellGroupMaxChargeCurrentA === null
    ? null
    : input.chargeCurrentDemandA <= cellGroupMaxChargeCurrentA;
  const withinBmsChargeLimit = input.chargeCurrentDemandA === undefined || input.bmsMaxChargeCurrentA === undefined
    ? null
    : input.chargeCurrentDemandA <= input.bmsMaxChargeCurrentA;
  const voltageRangeCompatible = !hasPackVoltageRange || !hasBmsVoltageRange
    ? null
    : (input.bmsMinVoltageV as number) <= (input.packMinVoltageV as number) &&
      (input.bmsMaxVoltageV as number) >= (input.packMaxVoltageV as number);
  const seriesCompatible = input.bmsSeries === undefined ? null : input.series === input.bmsSeries;
  const chemistryCompatible = input.packChemistry === undefined || input.bmsChemistry === undefined
    ? null
    : input.packChemistry === input.bmsChemistry;
  const compatibilityChecks = [
    withinCellContinuousLimit,
    withinBmsContinuousLimit,
    withinBmsPeakLimit,
    withinCellChargeLimit,
    withinBmsChargeLimit,
    voltageRangeCompatible,
    seriesCompatible,
    chemistryCompatible,
  ];
  const compatibility = compatibilityChecks.some((check) => check === false)
    ? false
    : compatibilityChecks.every((check) => check === true)
      ? true
      : null;

  return {
    continuousCurrentRequiredA: input.loadCurrentA,
    peakCurrentRequiredA: input.peakDemandA ?? null,
    cellGroupMaxCurrentA,
    cellGroupMaxChargeCurrentA,
    withinCellContinuousLimit,
    withinCellChargeLimit,
    withinBmsContinuousLimit,
    withinBmsPeakLimit,
    withinBmsChargeLimit,
    voltageRangeCompatible,
    seriesCompatible,
    chemistryCompatible,
    compatibility,
    warning: "Vérifier la durée de pointe, le courant de charge admissible des cellules, les seuils de coupure par cellule, la température, l'équilibrage et les protections selon les fiches fabricants.",
  };
}

export function calculateAutonomy(input: {
  energyWh: number;
  loadPowerW: number;
  usableDepthOfDischarge?: number;
  systemEfficiencyPercent?: number;
}) {
  finitePositive(input.energyWh, "energyWh");
  finitePositive(input.loadPowerW, "loadPowerW");
  const dod = input.usableDepthOfDischarge ?? 80;
  const efficiency = input.systemEfficiencyPercent ?? 90;
  clampPercent(dod, "usableDepthOfDischarge");
  clampPercent(efficiency, "systemEfficiencyPercent");
  const usableEnergyWh = input.energyWh * (dod / 100) * (efficiency / 100);
  return {
    usableEnergyWh,
    runtimeHours: finiteResult(usableEnergyWh / input.loadPowerW, "battery runtime"),
  };
}

export function calculateConverter(input: ConverterInput) {
  finitePositive(input.outputPowerW, "outputPowerW");
  finitePositive(input.inputVoltageV, "inputVoltageV");
  finitePositive(input.outputVoltageV, "outputVoltageV");
  clampPercent(input.efficiencyPercent, "efficiencyPercent");
  if (input.maxInputCurrentA !== undefined) finitePositive(input.maxInputCurrentA, "maxInputCurrentA");
  if (input.maxOutputCurrentA !== undefined) finitePositive(input.maxOutputCurrentA, "maxOutputCurrentA");

  const inputCurrentA = input.outputPowerW / (input.inputVoltageV * (input.efficiencyPercent / 100));
  const outputCurrentA = finiteResult(input.outputPowerW / input.outputVoltageV, "converter output current");
  finiteResult(inputCurrentA, "converter input current");
  return {
    inputCurrentA,
    outputCurrentA,
    meetsInputCurrentLimit: input.maxInputCurrentA === undefined ? null : inputCurrentA <= input.maxInputCurrentA,
    meetsOutputCurrentLimit: input.maxOutputCurrentA === undefined ? null : outputCurrentA <= input.maxOutputCurrentA,
    warning: "La puissance continue réelle, les pointes, la plage de tension d'entrée et le refroidissement doivent être vérifiés sur la fiche technique du convertisseur.",
  };
}
