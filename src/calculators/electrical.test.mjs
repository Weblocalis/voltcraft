import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateAutonomy,
  calculateBatteryPack,
  calculateBms,
  calculateCable,
  calculateConverter,
  calculateFuseRange,
  calculateLoadCurrent,
} from "./electrical.ts";

test("load current rises at low voltage for constant-power loads", () => {
  const nominal = calculateLoadCurrent(120, 12, 90);
  const lowVoltage = calculateLoadCurrent(120, 10, 90);

  assert.ok(Math.abs(nominal - 11.1111111111) < 1e-8);
  assert.ok(Math.abs(lowVoltage - 13.3333333333) < 1e-8);
  assert.ok(lowVoltage > nominal);
  assert.equal(calculateLoadCurrent(0, 10, 90), 0);
});

test("load current rejects invalid power, voltage and efficiency", () => {
  assert.throws(() => calculateLoadCurrent(-1, 12), RangeError);
  assert.throws(() => calculateLoadCurrent(10, 0), RangeError);
  assert.throws(() => calculateLoadCurrent(10, 12, 0), RangeError);
  assert.throws(() => calculateLoadCurrent(10, 12, 101), RangeError);
});

test("battery series increases voltage and parallel increases capacity", () => {
  const pack = calculateBatteryPack({ cellVoltage: 3.2, cellCapacityAh: 100, series: 4, parallel: 2 });
  assert.equal(pack.nominalVoltage, 12.8);
  assert.equal(pack.capacityAh, 200);
  assert.equal(pack.energyWh, 2560);
  assert.equal(pack.usableEnergyWh, 2048);
  assert.equal(pack.totalCells, 8);
});

test("battery pack rejects non-integer topology", () => {
  assert.throws(() => calculateBatteryPack({ cellVoltage: 3.2, cellCapacityAh: 100, series: 4.5, parallel: 1 }), RangeError);
});

test("cable calculation includes outgoing and return conductors", () => {
  const result = calculateCable({ currentA: 10, oneWayLengthM: 2, crossSectionMm2: 4, voltageV: 12, maxDropPercent: 1, maxAmpacityA: 20 });
  assert.ok(Math.abs(result.voltageDropV - 0.175) < 1e-9);
  assert.equal(result.meetsAmpacity, true);
  assert.equal(result.meetsVoltageDrop, false);
});

test("cable ampacity is unknown when installation limit is not supplied", () => {
  const result = calculateCable({ currentA: 10, oneWayLengthM: 1, crossSectionMm2: 4, voltageV: 12 });
  assert.equal(result.meetsAmpacity, null);
});

test("fuse helper refuses validation without verified cable ampacity", () => {
  const result = calculateFuseRange(10);
  assert.equal(result.minimumStandardRatingA, 15);
  assert.equal(result.compatible, null);
  assert.equal(result.ampacityVerified, false);
});

test("fuse helper rejects a rating above cable ampacity or equipment limit", () => {
  const equipmentConflict = calculateFuseRange(18, 20, 40);
  assert.equal(equipmentConflict.minimumStandardRatingA, 25);
  assert.equal(equipmentConflict.compatible, false);

  const cableConflict = calculateFuseRange(10, 30, 10);
  assert.equal(cableConflict.minimumStandardRatingA, 15);
  assert.equal(cableConflict.compatible, false);
});

test("fuse helper validates only when cable ampacity is supplied and limits allow it", () => {
  const result = calculateFuseRange(10, 20, 20);
  assert.equal(result.minimumStandardRatingA, 15);
  assert.equal(result.maximumPermittedRatingA, 20);
  assert.equal(result.compatible, true);
  assert.equal(result.ampacityVerified, true);
});

test("BMS checks parallel cell capability and manufacturer limits without inferred peaks", () => {
  const result = calculateBms({
    series: 4,
    parallel: 2,
    loadCurrentA: 30,
    cellMaxDischargeCurrentA: 20,
    cellMaxChargeCurrentA: 10,
    bmsContinuousCurrentA: 40,
    bmsPeakCurrentA: 80,
    peakDemandA: 70,
    bmsSeries: 4,
    packChemistry: "LiFePO4",
    bmsChemistry: "LiFePO4",
    chargeCurrentDemandA: 15,
    bmsMaxChargeCurrentA: 20,
    packMinVoltageV: 10,
    packMaxVoltageV: 14.6,
    bmsMinVoltageV: 9,
    bmsMaxVoltageV: 15,
  });
  assert.equal(result.cellGroupMaxCurrentA, 40);
  assert.equal(result.withinCellContinuousLimit, true);
  assert.equal(result.withinBmsContinuousLimit, true);
  assert.equal(result.withinBmsPeakLimit, true);
  assert.equal(result.withinCellChargeLimit, true);
  assert.equal(result.seriesCompatible, true);
  assert.equal(result.chemistryCompatible, true);
  assert.equal(result.compatibility, true);
  assert.equal(result.peakCurrentRequiredA, 70);
});

test("BMS overall compatibility fails when a known voltage or current limit is exceeded", () => {
  const result = calculateBms({
    series: 4,
    parallel: 2,
    loadCurrentA: 30,
    cellMaxDischargeCurrentA: 20,
    bmsContinuousCurrentA: 25,
    bmsPeakCurrentA: 80,
    peakDemandA: 70,
    bmsSeries: 4,
    packChemistry: "LiFePO4",
    bmsChemistry: "LiFePO4",
    chargeCurrentDemandA: 15,
    bmsMaxChargeCurrentA: 20,
    packMinVoltageV: 10,
    packMaxVoltageV: 14.6,
    bmsMinVoltageV: 11,
    bmsMaxVoltageV: 15,
  });
  assert.equal(result.withinBmsContinuousLimit, false);
  assert.equal(result.voltageRangeCompatible, false);
  assert.equal(result.compatibility, false);
});

test("BMS leaves missing manufacturer data unverified", () => {
  const result = calculateBms({ series: 4, parallel: 1, loadCurrentA: 12 });
  assert.equal(result.cellGroupMaxCurrentA, null);
  assert.equal(result.withinCellContinuousLimit, null);
  assert.equal(result.withinBmsContinuousLimit, null);
  assert.equal(result.withinBmsPeakLimit, null);
  assert.equal(result.compatibility, null);
});

test("BMS rejects invalid topology and manufacturer limits", () => {
  assert.throws(() => calculateBms({ series: 4, parallel: 0, loadCurrentA: 10 }), RangeError);
  assert.throws(() => calculateBms({ series: 4, parallel: 1, loadCurrentA: 10, bmsSeries: 2.5 }), RangeError);
});

test("BMS validates charge current and full pack voltage range", () => {
  const valid = calculateBms({
    series: 4, parallel: 2, loadCurrentA: 20,
    chargeCurrentDemandA: 15, bmsMaxChargeCurrentA: 20,
    packMinVoltageV: 10, packMaxVoltageV: 14.6,
    bmsMinVoltageV: 9, bmsMaxVoltageV: 15,
  });
  assert.equal(valid.withinBmsChargeLimit, true);
  assert.equal(valid.withinCellChargeLimit, null);
  assert.equal(valid.voltageRangeCompatible, true);

  const invalid = calculateBms({
    series: 4, parallel: 2, loadCurrentA: 20,
    chargeCurrentDemandA: 25, bmsMaxChargeCurrentA: 20,
    packMinVoltageV: 10, packMaxVoltageV: 14.6,
    bmsMinVoltageV: 11, bmsMaxVoltageV: 14,
  });
  assert.equal(invalid.withinBmsChargeLimit, false);
  assert.equal(invalid.voltageRangeCompatible, false);
});

test("BMS validates cell charge current using parallel branches", () => {
  const valid = calculateBms({
    series: 4, parallel: 3, loadCurrentA: 10,
    chargeCurrentDemandA: 24, cellMaxChargeCurrentA: 8,
    bmsMaxChargeCurrentA: 30,
  });
  assert.equal(valid.cellGroupMaxChargeCurrentA, 24);
  assert.equal(valid.withinCellChargeLimit, true);

  const invalid = calculateBms({
    series: 4, parallel: 2, loadCurrentA: 10,
    chargeCurrentDemandA: 18, cellMaxChargeCurrentA: 8,
    bmsMaxChargeCurrentA: 30,
  });
  assert.equal(invalid.cellGroupMaxChargeCurrentA, 16);
  assert.equal(invalid.withinCellChargeLimit, false);
  assert.equal(invalid.compatibility, false);
});

test("BMS leaves incomplete charge and voltage specifications unverified", () => {
  const result = calculateBms({
    series: 4, parallel: 1, loadCurrentA: 5,
    chargeCurrentDemandA: 4, packMinVoltageV: 10, packMaxVoltageV: 14.6,
  });
  assert.equal(result.withinBmsChargeLimit, null);
  assert.equal(result.voltageRangeCompatible, null);
});

test("BMS rejects inverted voltage ranges", () => {
  assert.throws(() => calculateBms({
    series: 4, parallel: 1, loadCurrentA: 5,
    packMinVoltageV: 15, packMaxVoltageV: 10,
  }), RangeError);
});

test("autonomy accounts for usable capacity and system efficiency", () => {
  const result = calculateAutonomy({ energyWh: 1000, loadPowerW: 100, usableDepthOfDischarge: 80, systemEfficiencyPercent: 90 });
  assert.equal(result.usableEnergyWh, 720);
  assert.equal(result.runtimeHours, 7.2);
});

test("converter reports input and output current and limit checks", () => {
  const result = calculateConverter({ outputPowerW: 120, inputVoltageV: 12, outputVoltageV: 24, efficiencyPercent: 90, maxInputCurrentA: 12, maxOutputCurrentA: 6 });
  assert.ok(Math.abs(result.inputCurrentA - 11.1111111111) < 1e-8);
  assert.equal(result.outputCurrentA, 5);
  assert.equal(result.meetsInputCurrentLimit, true);
  assert.equal(result.meetsOutputCurrentLimit, true);
});

test("invalid converter efficiency is rejected", () => {
  assert.throws(() => calculateConverter({ outputPowerW: 100, inputVoltageV: 12, outputVoltageV: 24, efficiencyPercent: 0 }), RangeError);
});

test("rejects unsafe battery topology and derived cell counts", () => {
  assert.throws(() => calculateBatteryPack({
    cellVoltage: 3.2, cellCapacityAh: 10, series: Number.MAX_SAFE_INTEGER + 1, parallel: 1,
  }), RangeError);
  assert.throws(() => calculateBatteryPack({
    cellVoltage: 3.2, cellCapacityAh: 10, series: 100_000_000, parallel: 100_000_000,
  }), RangeError);
  assert.throws(() => calculateBms({
    series: Number.MAX_SAFE_INTEGER + 1, parallel: 1, loadCurrentA: 1,
  }), RangeError);
});

test("rejects non-finite results from extreme but finite electrical inputs", () => {
  assert.throws(() => calculateLoadCurrent(1e308, Number.MIN_VALUE), RangeError);
  assert.throws(() => calculateBatteryPack({
    cellVoltage: 1e308, cellCapacityAh: 1e308, series: 1, parallel: 1,
  }), RangeError);
  assert.throws(() => calculateCable({
    currentA: 1e308, oneWayLengthM: 1e308, crossSectionMm2: Number.MIN_VALUE, voltageV: 12,
  }), RangeError);
  const oversizedFuseDemand = calculateFuseRange(1e308);
  assert.equal(oversizedFuseDemand.minimumStandardRatingA, null);
  assert.equal(oversizedFuseDemand.compatible, false);
  assert.throws(() => calculateAutonomy({
    energyWh: 1e308, loadPowerW: Number.MIN_VALUE, usableDepthOfDischarge: 100, systemEfficiencyPercent: 100,
  }), RangeError);
  assert.throws(() => calculateConverter({
    outputPowerW: 1e308, inputVoltageV: Number.MIN_VALUE, outputVoltageV: 12, efficiencyPercent: 90,
  }), RangeError);
  assert.throws(() => calculateBms({
    series: 1, parallel: 2, loadCurrentA: 1,
    cellMaxDischargeCurrentA: 1e308,
  }), RangeError);
});

test("battery energy and autonomy stay consistent across the configured profile topologies", () => {
  const profiles = [
    { name: "Li-ion 18650", voltage: 3.7, capacity: 2.5, series: 1, parallel: 1, dod: 80, expectedEnergyWh: 9.25, expectedUsableWh: 6.66 },
    { name: "LiFePO4 cell pack", voltage: 3.2, capacity: 100, series: 4, parallel: 1, dod: 90, expectedEnergyWh: 1280, expectedUsableWh: 1036.8 },
    { name: "Lead-acid 12V monobloc", voltage: 12, capacity: 50, series: 1, parallel: 1, dod: 50, expectedEnergyWh: 600, expectedUsableWh: 270 },
    { name: "LiFePO4 12V monobloc", voltage: 12.8, capacity: 100, series: 1, parallel: 1, dod: 90, expectedEnergyWh: 1280, expectedUsableWh: 1036.8 },
    { name: "Two 6V batteries in series", voltage: 6, capacity: 200, series: 2, parallel: 1, dod: 50, expectedEnergyWh: 2400, expectedUsableWh: 1080 },
  ];

  for (const profile of profiles) {
    const pack = calculateBatteryPack({
      cellVoltage: profile.voltage,
      cellCapacityAh: profile.capacity,
      series: profile.series,
      parallel: profile.parallel,
      usableDepthOfDischarge: profile.dod,
    });
    const autonomy = calculateAutonomy({
      energyWh: pack.energyWh,
      loadPowerW: 100,
      usableDepthOfDischarge: profile.dod,
      systemEfficiencyPercent: 90,
    });

    assert.equal(pack.energyWh, profile.expectedEnergyWh, profile.name + " nominal energy");
    assert.equal(pack.usableEnergyWh, profile.expectedEnergyWh * profile.dod / 100, profile.name + " usable energy before system losses");
    assert.ok(Math.abs(autonomy.usableEnergyWh - profile.expectedUsableWh) < 1e-9, profile.name + " usable energy after system losses");
    assert.ok(Math.abs(autonomy.runtimeHours - profile.expectedUsableWh / 100) < 1e-9, profile.name + " autonomy");
  }
});

test("series topology changes pack voltage while parallel topology changes capacity and energy", () => {
  const seriesPack = calculateBatteryPack({ cellVoltage: 3.2, cellCapacityAh: 100, series: 4, parallel: 1, usableDepthOfDischarge: 90 });
  const parallelPack = calculateBatteryPack({ cellVoltage: 3.2, cellCapacityAh: 100, series: 4, parallel: 2, usableDepthOfDischarge: 90 });

  assert.equal(seriesPack.nominalVoltage, 12.8);
  assert.equal(seriesPack.capacityAh, 100);
  assert.equal(seriesPack.energyWh, 1280);
  assert.equal(parallelPack.nominalVoltage, 12.8);
  assert.equal(parallelPack.capacityAh, 200);
  assert.equal(parallelPack.energyWh, 2560);
  assert.equal(parallelPack.usableEnergyWh, 2304);
});

