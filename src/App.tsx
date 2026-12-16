/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useMemo } from 'react';
import { 
  BatteryCharging, 
  ShieldAlert, 
  Cpu, 
  Zap, 
  Download, 
  RotateCcw, 
  Sliders, 
  ZoomIn, 
  ZoomOut, 
  Maximize2, 
  CheckCircle2, 
  AlertTriangle,
  BookOpen,
  Layers,
  Activity,
  Box,
  Clock,
  Smartphone,
  Check,
  Plus,
  LineChart as LineChartIcon,
  DollarSign,
  Calculator
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { calculateAutonomy, calculateBatteryPack, calculateBms, calculateCable, calculateConverter, calculateFuseRange, calculateLoadCurrent } from './calculators/electrical';

interface BatteryPreset {
  id: string;
  name: string;
  chemistry: string;
  nominalVoltage: number;
  maxVoltage: number;
  minVoltage: number;
  defaultCapacity: number;
  description: string;
  needsBms: boolean;
  isCylindrical?: boolean;
}

interface ConnectedDevice {
  id: string;
  name: string;
  watts: number;
  quantity: number;
  enabled: boolean;
}

const MAX_BMS_INPUT = 1_000_000;
const MAX_CABLE_LENGTH_M = 1_000;
const MAX_CABLE_SECTION_MM2 = 10_000;
const MAX_CABLE_LIMIT_A = 1_000_000;

const boundedNumber = (raw: string, fallback: number, min: number, max: number): number => {
  const value = Number(raw);
  if (!raw.trim() || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
};

const PRESETS: BatteryPreset[] = [
  {
    id: 'li_ion_18650',
    name: 'Cellule Li-ion 18650',
    chemistry: 'Lithium-ion (NMC/NCR)',
    nominalVoltage: 3.7,
    maxVoltage: 4.2,
    minVoltage: 3.0,
    defaultCapacity: 2.5,
    description: 'Cellule cylindrique 3.7V (Powerbank, Lampe, E-cigarette, Appareil portable)',
    needsBms: true,
    isCylindrical: true,
  },
  {
    id: 'lifepo4_cell',
    name: 'Cellule LiFePO4 prismatique',
    chemistry: 'Lithium Fer Phosphate',
    nominalVoltage: 3.2,
    maxVoltage: 3.65,
    minVoltage: 2.5,
    defaultCapacity: 100,
    description: 'Cellule 3.2V haute capacité pour stockage solaire stationnaire / Powerwall',
    needsBms: true,
    isCylindrical: false,
  },
  {
    id: 'lead_acid_12v',
    name: 'Batterie Plomb / AGM 12V',
    chemistry: 'Plomb-acide étanche AGM/GEL',
    nominalVoltage: 12.0,
    maxVoltage: 14.4,
    minVoltage: 10.5,
    defaultCapacity: 50,
    description: 'Batterie monobloc 12V pour camping-car, nautisme et secours',
    needsBms: false,
    isCylindrical: false,
  },
  {
    id: 'lifepo4_12v',
    name: 'Batterie LiFePO4 12V (drop-in)',
    chemistry: 'LiFePO4 12.8V intégrée',
    nominalVoltage: 12.8,
    maxVoltage: 14.6,
    minVoltage: 10.0,
    defaultCapacity: 100,
    description: 'Batterie 12.8V lithium haute performance avec BMS interne',
    needsBms: false,
    isCylindrical: false,
  },
  {
    id: 'battery_6v',
    name: 'Batterie 6V Golf Car / Cyclage',
    chemistry: 'Plomb ouvert / AGM',
    nominalVoltage: 6.0,
    maxVoltage: 7.2,
    minVoltage: 5.0,
    defaultCapacity: 200,
    description: 'Batterie 6V robuste pour véhicules lents, golf cars et traction',
    needsBms: false,
    isCylindrical: false,
  },
  {
    id: 'custom',
    name: 'Personnalisé',
    chemistry: 'Autre chimie',
    nominalVoltage: 3.7,
    maxVoltage: 4.2,
    minVoltage: 3.0,
    defaultCapacity: 50,
    description: 'Valeurs unitaires personnalisées',
    needsBms: true,
    isCylindrical: false,
  }
];

const DEVICES_BY_PRESET: Record<string, ConnectedDevice[]> = {
  li_ion_18650: [
    { id: 'smartphone', name: 'Smartphone / iPhone (Recharge USB 5V)', watts: 10, quantity: 1, enabled: true },
    { id: 'earbuds', name: 'Écouteurs Bluetooth / Montre connectée', watts: 3, quantity: 0, enabled: false },
    { id: 'flashlight', name: 'Lampe torche LED / Frontale', watts: 5, quantity: 0, enabled: false },
    { id: 'vape', name: 'E-cigarette / Pod mod', watts: 15, quantity: 0, enabled: false },
    { id: 'router_pocket', name: 'Routeur WiFi 4G portable', watts: 8, quantity: 0, enabled: false },
  ],
  lifepo4_cell: [
    { id: 'solar_router', name: 'Box internet / Routeur 12V (via step-up)', watts: 12, quantity: 1, enabled: true },
    { id: 'emergency_led', name: 'Éclairage de secours LED 3.2V/12V', watts: 10, quantity: 0, enabled: false },
    { id: 'water_pump_small', name: 'Petite pompe à eau solaire', watts: 25, quantity: 0, enabled: false },
    { id: 'usb_charger_module', name: 'Module chargeur USB convertisseur', watts: 15, quantity: 0, enabled: false },
  ],
  lead_acid_12v: [
    { id: 'mini_fridge', name: 'Mini-réfrigérateur à compression 12V', watts: 50, quantity: 1, enabled: true },
    { id: 'camper_led', name: 'Éclairage LED camping-car', watts: 15, quantity: 0, enabled: false },
    { id: 'water_pump', name: 'Pompe à eau immergée 12V', watts: 40, quantity: 0, enabled: false },
    { id: 'diesel_heater', name: 'Chauffage stationnaire (Webasto/Eberspacher)', watts: 40, quantity: 0, enabled: false },
    { id: 'laptop_car', name: 'Chargeur PC portable 12V (Allume-cigare)', watts: 65, quantity: 0, enabled: false },
  ],
  lifepo4_12v: [
    { id: 'mini_fridge_f', name: 'Réfrigérateur 12V haut rendement', watts: 60, quantity: 1, enabled: true },
    { id: 'inverter_230v', name: 'Onduleur 230V (Appareils 230V)', watts: 150, quantity: 0, enabled: false },
    { id: 'diesel_heater', name: 'Chauffage stationnaire diesel', watts: 40, quantity: 0, enabled: false },
    { id: 'drone_charger', name: 'Station de charge batteries drone', watts: 80, quantity: 0, enabled: false },
    { id: 'water_pump', name: 'Groupe hydroфор 12V', watts: 70, quantity: 0, enabled: false },
  ],
  battery_6v: [
    { id: 'golf_motor', name: 'Moteur de traction / Chariot de golf', watts: 350, quantity: 1, enabled: true },
    { id: 'work_light_6v', name: 'Projecteur de travail ancien 6V', watts: 30, quantity: 0, enabled: false },
    { id: 'vintage_radio', name: 'Radio / Électronique ancienne 6V', watts: 15, quantity: 0, enabled: false },
  ],
  custom: [
    { id: 'custom_load_1', name: 'Appareil standard 12V/24V', watts: 50, quantity: 1, enabled: true },
    { id: 'custom_load_2', name: 'Électronique secondaire', watts: 20, quantity: 0, enabled: false },
  ]
};

export default function App() {
  // Configuration State
  const [selectedPresetId, setSelectedPresetId] = useState<string>('li_ion_18650');
  const [unitVoltage, setUnitVoltage] = useState<number>(3.7);
  const [maxVoltage, setMaxVoltage] = useState<number>(4.2);
  const [minVoltage, setMinVoltage] = useState<number>(3.0);
  const [unitCapacity, setUnitCapacity] = useState<number>(2.5);
  const [usableDepthOfDischarge, setUsableDepthOfDischarge] = useState<number>(80);
  const [chemistry, setChemistry] = useState<string>('Lithium-ion (NMC/NCR)');
  const [isCylindricalView, setIsCylindricalView] = useState<boolean>(true);
  
  const [seriesCount, setSeriesCount] = useState<number>(1);
  const [parallelCount, setParallelCount] = useState<number>(1);
  
  // Cost Estimation State
  const [unitCellPrice, setUnitCellPrice] = useState<number>(3.50);
  const [bmsPrice, setBmsPrice] = useState<number>(15.00);
  const [bmsChemistry, setBmsChemistry] = useState<string>('');
  const [bmsSeriesCount, setBmsSeriesCount] = useState<string>('');
  const [bmsContinuousCurrentA, setBmsContinuousCurrentA] = useState<string>('');
  const [bmsPeakCurrentA, setBmsPeakCurrentA] = useState<string>('');
  const [bmsPeakDemandA, setBmsPeakDemandA] = useState<string>('');
  const [cellMaxDischargeCurrentA, setCellMaxDischargeCurrentA] = useState<string>('');
  const [cellMaxDischargeRateC, setCellMaxDischargeRateC] = useState<string>('');
  const [cellMaxChargeCurrentA, setCellMaxChargeCurrentA] = useState<string>('');
  const [bmsMaxChargeCurrentA, setBmsMaxChargeCurrentA] = useState<string>('');
  const [chargeCurrentDemandA, setChargeCurrentDemandA] = useState<string>('');
  const [bmsMinVoltageV, setBmsMinVoltageV] = useState<string>('');
  const [bmsMaxVoltageV, setBmsMaxVoltageV] = useState<string>('');

  // Devices state
  const [devices, setDevices] = useState<ConnectedDevice[]>(DEVICES_BY_PRESET['li_ion_18650']);
  const [newDeviceName, setNewDeviceName] = useState<string>('');
  const [newDeviceWatts, setNewDeviceWatts] = useState<number>(20);

  // Mobile navigation tabs
  const [mobileTab, setMobileTab] = useState<'all' | 'config' | 'schema' | 'chart' | 'cost' | 'boost' | 'guide'>('all');
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [animMode, setAnimMode] = useState<'discharge' | 'charge' | 'off'>('discharge');
  const [boostTargetVoltage, setBoostTargetVoltage] = useState<number>(12);
  const [boostEfficiency, setBoostEfficiency] = useState<number>(88);
  const [systemEfficiencyPercent, setSystemEfficiencyPercent] = useState<number>(90);
  const [cableLengthM, setCableLengthM] = useState<string>('1');
  const [cableSectionMm2, setCableSectionMm2] = useState<string>('4');
  const [cableConductor, setCableConductor] = useState<'copper' | 'aluminium'>('copper');
  const [cableMaxDropPercent, setCableMaxDropPercent] = useState<number>(3);
  const [cableAmpacityA, setCableAmpacityA] = useState<string>('');
  const [equipmentMaxFuseA, setEquipmentMaxFuseA] = useState<string>('');
  const [copiedNotification, setCopiedNotification] = useState<boolean>(false);
  const svgRef = useRef<SVGSVGElement | null>(null);

  // Handle Preset Change
  const handlePresetChange = (presetId: string) => {
    setSelectedPresetId(presetId);
    setBmsChemistry('');
    setBmsSeriesCount('');
    setBmsContinuousCurrentA('');
    setBmsPeakCurrentA('');
    setBmsPeakDemandA('');
    setCellMaxDischargeCurrentA('');
    setCellMaxDischargeRateC('');
    setCellMaxChargeCurrentA('');
    setBmsMaxChargeCurrentA('');
    setChargeCurrentDemandA('');
    setBmsMinVoltageV('');
    setBmsMaxVoltageV('');
    const found = PRESETS.find(p => p.id === presetId);
    if (found) {
      setUnitVoltage(found.nominalVoltage);
      setMaxVoltage(found.maxVoltage);
      setMinVoltage(found.minVoltage);
      setUnitCapacity(found.defaultCapacity);
      setUsableDepthOfDischarge(
        presetId === 'lead_acid_12v' || presetId === 'battery_6v' ? 50
          : presetId === 'lifepo4_cell' || presetId === 'lifepo4_12v' ? 90
            : 80
      );
      setChemistry(found.chemistry);
      setIsCylindricalView(!!found.isCylindrical);
      
      const tailoredList = DEVICES_BY_PRESET[presetId] || DEVICES_BY_PRESET['custom'];
      setDevices(tailoredList.map((d, i) => i === 0 ? { ...d, enabled: true, quantity: Math.max(1, d.quantity) } : { ...d }));

      if (presetId === 'li_ion_18650') {
        setSeriesCount(1);
        setParallelCount(1);
        setUnitCellPrice(3.50);
        setBmsPrice(12.00);
      } else if (presetId === 'lifepo4_cell') {
        setSeriesCount(4);
        setParallelCount(1);
        setUnitCellPrice(65.00);
        setBmsPrice(45.00);
      } else if (presetId === 'lead_acid_12v') {
        setSeriesCount(1);
        setParallelCount(1);
        setUnitCellPrice(55.00);
        setBmsPrice(0.00);
      } else if (presetId === 'lifepo4_12v') {
        setSeriesCount(1);
        setParallelCount(1);
        setUnitCellPrice(149.00);
        setBmsPrice(0.00);
      } else if (presetId === 'battery_6v') {
        setSeriesCount(2);
        setParallelCount(1);
        setUnitCellPrice(45.00);
        setBmsPrice(0.00);
      } else {
        setSeriesCount(1);
        setParallelCount(1);
        setUnitCellPrice(10.00);
        setBmsPrice(15.00);
      }
    }
  };

  const toggleDevice = (id: string) => {
    setDevices(devices.map(d => d.id === id ? { ...d, enabled: !d.enabled, quantity: !d.enabled && d.quantity === 0 ? 1 : d.quantity } : d));
  };

  const updateDeviceQuantity = (id: string, qty: number) => {
    const newQty = Math.min(100, Math.max(0, Math.trunc(qty)));
    setDevices(devices.map(d => d.id === id ? { ...d, quantity: newQty, enabled: newQty > 0 ? true : d.enabled } : d));
  };

  const updateDeviceWatts = (id: string, watts: number) => {
    const newWatts = Math.min(2000, Math.max(1, Number.isFinite(watts) ? watts : 1));
    setDevices(devices.map(d => d.id === id ? { ...d, watts: newWatts } : d));
  };

  const handleAddCustomDevice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeviceName.trim() || devices.length >= 25) return;
    const newDev: ConnectedDevice = {
      id: `custom_${Date.now()}`,
      name: newDeviceName.trim(),
      watts: newDeviceWatts,
      quantity: 1,
      enabled: true
    };
    setDevices([...devices, newDev]);
    setNewDeviceName('');
    setNewDeviceWatts(20);
  };

  // Calculations
  const nominalTotalVoltage = Number((unitVoltage * seriesCount).toFixed(2));
  const maxTotalVoltage = Number((maxVoltage * seriesCount).toFixed(2));
  const minTotalVoltage = Number((minVoltage * seriesCount).toFixed(2));
  const voltageRangeValid = Number.isFinite(minVoltage) && Number.isFinite(unitVoltage) &&
    Number.isFinite(maxVoltage) && minVoltage > 0 && minVoltage <= unitVoltage &&
    unitVoltage <= maxVoltage;
  const curveMinTotalVoltage = voltageRangeValid ? minTotalVoltage : nominalTotalVoltage;
  const curveMaxTotalVoltage = voltageRangeValid ? maxTotalVoltage : nominalTotalVoltage;
  const batteryDepthOfDischarge = usableDepthOfDischarge;
  const batteryPack = calculateBatteryPack({
    cellVoltage: unitVoltage,
    cellCapacityAh: unitCapacity,
    series: seriesCount,
    parallel: parallelCount,
    usableDepthOfDischarge: batteryDepthOfDischarge,
  });
  const totalCapacity = Number(batteryPack.capacityAh.toFixed(2));
  const totalEnergyWh = Number(batteryPack.energyWh.toFixed(1));
  const totalCells = batteryPack.totalCells;

  // Cost Estimation calculations
  const totalCellsCost = Number((unitCellPrice * totalCells).toFixed(2));
  const totalPackCost = Number((totalCellsCost + bmsPrice).toFixed(2));

  const isMonoblocPreset = ['lead_acid_12v', 'lifepo4_12v', 'battery_6v'].includes(selectedPresetId);
  const unitLabel = isMonoblocPreset ? 'batterie' : 'cellule';
  const unitLabelPlural = isMonoblocPreset ? 'batteries' : 'cellules';

  const loadPowerWatts = devices.reduce((sum, d) => sum + (d.enabled && d.quantity > 0 ? d.watts * d.quantity : 0), 0);
  // Efficiency is configurable; default remains a conservative 90%.
  const nominalLoadCurrent = calculateLoadCurrent(loadPowerWatts, nominalTotalVoltage, systemEfficiencyPercent);
  const maxLoadCurrent = voltageRangeValid
    ? calculateLoadCurrent(loadPowerWatts, minTotalVoltage, systemEfficiencyPercent)
    : 0;

  const isOver24VLimit = nominalTotalVoltage > 25.6;
  const optionalPositiveNumber = (value: string): number | undefined => {
    if (!value.trim()) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 && parsed <= MAX_BMS_INPUT ? parsed : undefined;
  };
  const optionalPositiveInteger = (value: string): number | undefined => {
    if (!value.trim()) return undefined;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : undefined;
  };
  const bmsSeriesValue = optionalPositiveInteger(bmsSeriesCount);
  const bmsNumericInputs = [
    bmsContinuousCurrentA,
    bmsPeakCurrentA,
    bmsPeakDemandA,
    cellMaxDischargeCurrentA,
    cellMaxDischargeRateC,
    cellMaxChargeCurrentA,
    bmsMaxChargeCurrentA,
    chargeCurrentDemandA,
    bmsMinVoltageV,
    bmsMaxVoltageV,
  ];
  const hasInvalidBmsInput = bmsNumericInputs.some((value) =>
    value.trim() !== '' && optionalPositiveNumber(value) === undefined
  ) || (bmsSeriesCount.trim() !== '' && bmsSeriesValue === undefined);
  const directCellDischargeLimitA = optionalPositiveNumber(cellMaxDischargeCurrentA);
  const cellDischargeRateC = optionalPositiveNumber(cellMaxDischargeRateC);
  const rateBasedCellDischargeLimitA = cellDischargeRateC === undefined
    ? undefined
    : unitCapacity * cellDischargeRateC;
  const effectiveCellDischargeLimitA = directCellDischargeLimitA === undefined
    ? rateBasedCellDischargeLimitA
    : rateBasedCellDischargeLimitA === undefined
      ? directCellDischargeLimitA
      : Math.min(directCellDischargeLimitA, rateBasedCellDischargeLimitA);
  const bmsCalculation = calculateBms({
    series: seriesCount,
    parallel: parallelCount,
    loadCurrentA: maxLoadCurrent,
    ...(effectiveCellDischargeLimitA !== undefined ? { cellMaxDischargeCurrentA: effectiveCellDischargeLimitA } : {}),
    ...(optionalPositiveNumber(cellMaxChargeCurrentA) !== undefined ? { cellMaxChargeCurrentA: optionalPositiveNumber(cellMaxChargeCurrentA) } : {}),
    ...(optionalPositiveNumber(bmsContinuousCurrentA) !== undefined ? { bmsContinuousCurrentA: optionalPositiveNumber(bmsContinuousCurrentA) } : {}),
    ...(optionalPositiveNumber(bmsPeakCurrentA) !== undefined ? { bmsPeakCurrentA: optionalPositiveNumber(bmsPeakCurrentA) } : {}),
    ...(optionalPositiveNumber(bmsPeakDemandA) !== undefined ? { peakDemandA: optionalPositiveNumber(bmsPeakDemandA) } : {}),
    ...(bmsSeriesValue !== undefined ? { bmsSeries: bmsSeriesValue } : {}),
    ...(bmsChemistry ? { packChemistry: chemistry, bmsChemistry } : {}),
    ...(optionalPositiveNumber(chargeCurrentDemandA) !== undefined ? { chargeCurrentDemandA: optionalPositiveNumber(chargeCurrentDemandA) } : {}),
    ...(optionalPositiveNumber(bmsMaxChargeCurrentA) !== undefined ? { bmsMaxChargeCurrentA: optionalPositiveNumber(bmsMaxChargeCurrentA) } : {}),
    ...(optionalPositiveNumber(bmsMinVoltageV) !== undefined ? { bmsMinVoltageV: optionalPositiveNumber(bmsMinVoltageV) } : {}),
    ...(optionalPositiveNumber(bmsMaxVoltageV) !== undefined ? { bmsMaxVoltageV: optionalPositiveNumber(bmsMaxVoltageV) } : {}),
    packMinVoltageV: voltageRangeValid ? minTotalVoltage : nominalTotalVoltage,
    packMaxVoltageV: voltageRangeValid ? maxTotalVoltage : nominalTotalVoltage,
  });

  const cableLengthValue = Number(cableLengthM);
  const cableSectionValue = Number(cableSectionMm2);
  const cableAmpacityValue = cableAmpacityA.trim() ? Number(cableAmpacityA) : undefined;
  const equipmentFuseLimitValue = equipmentMaxFuseA.trim() ? Number(equipmentMaxFuseA) : undefined;
  const cableInputsValid = Number.isFinite(cableLengthValue) && cableLengthValue > 0 && cableLengthValue <= MAX_CABLE_LENGTH_M &&
    Number.isFinite(cableSectionValue) && cableSectionValue > 0 && cableSectionValue <= MAX_CABLE_SECTION_MM2 &&
    (cableAmpacityValue === undefined || (Number.isFinite(cableAmpacityValue) && cableAmpacityValue > 0 && cableAmpacityValue <= MAX_CABLE_LIMIT_A)) &&
    (equipmentFuseLimitValue === undefined || (Number.isFinite(equipmentFuseLimitValue) && equipmentFuseLimitValue > 0 && equipmentFuseLimitValue <= MAX_CABLE_LIMIT_A));
  const cableCalculation = maxLoadCurrent > 0 && cableInputsValid
    ? calculateCable({
        currentA: maxLoadCurrent,
        oneWayLengthM: cableLengthValue,
        crossSectionMm2: cableSectionValue,
        voltageV: minTotalVoltage,
        maxDropPercent: cableMaxDropPercent,
        conductor: cableConductor,
        ...(cableAmpacityValue !== undefined ? { maxAmpacityA: cableAmpacityValue } : {}),
      })
    : null;
  const fuseCalculation = maxLoadCurrent > 0 && cableInputsValid
    ? calculateFuseRange(maxLoadCurrent, equipmentFuseLimitValue, cableAmpacityValue)
    : null;

  const boostOutputPower = loadPowerWatts;
  const converterInputsValid = voltageRangeValid && Number.isFinite(boostTargetVoltage) && boostTargetVoltage >= 3.3 &&
    boostTargetVoltage <= 48 && Number.isFinite(boostEfficiency) &&
    boostEfficiency >= 70 && boostEfficiency <= 98;
  const boostCalculation = boostOutputPower > 0 && minTotalVoltage > 0 && converterInputsValid
    ? calculateConverter({ outputPowerW: boostOutputPower, inputVoltageV: minTotalVoltage, outputVoltageV: boostTargetVoltage, efficiencyPercent: boostEfficiency })
    : null;
  const converterMode = boostTargetVoltage > nominalTotalVoltage
    ? 'Élévation de tension (boost)'
    : boostTargetVoltage < nominalTotalVoltage
      ? 'Abaissement de tension (buck)'
      : 'Tension nominale identique';

  const autonomy = loadPowerWatts > 0
    ? calculateAutonomy({ energyWh: totalEnergyWh, loadPowerW: loadPowerWatts, usableDepthOfDischarge: batteryDepthOfDischarge, systemEfficiencyPercent })
    : null;
  const totalHoursDecimal = autonomy?.runtimeHours ?? 0;
  const runtimeHours = Math.floor(totalHoursDecimal);
  const runtimeMinutes = Math.round((totalHoursDecimal - runtimeHours) * 60);

  // Strictly bound discharge curve data between maxTotalVoltage (at 0 min) and minTotalVoltage (at end)
  const dischargeData = useMemo(() => {
    const points = [];
    const steps = 10;
    const totalH = totalHoursDecimal;

    for (let i = 0; i <= steps; i++) {
      const pct = i / steps;
      const timeHours = Number((pct * totalH).toFixed(2));
      
      // Strict interpolation between maxTotalVoltage and minTotalVoltage without exceeding limits
      let v = curveMaxTotalVoltage - (curveMaxTotalVoltage - curveMinTotalVoltage) * Math.pow(pct, 1.25);
      if (pct === 0) v = curveMaxTotalVoltage;
      if (pct === 1) v = curveMinTotalVoltage;
      // Clamp strictly
      if (v > curveMaxTotalVoltage) v = curveMaxTotalVoltage;
      if (v < curveMinTotalVoltage) v = curveMinTotalVoltage;

      points.push({
        time: timeHours <= 1 ? `${Math.round(timeHours * 60)} min` : `${timeHours.toFixed(1)} h`,
        voltage: Number(v.toFixed(2)),
        percent: Math.round((1 - pct) * 100)
      });
    }
    return points;
  }, [curveMaxTotalVoltage, curveMinTotalVoltage, totalHoursDecimal]);

  const handleReset = () => {
    handlePresetChange('li_ion_18650');
    setSeriesCount(1);
    setParallelCount(1);
    setNewDeviceName('');
    setNewDeviceWatts(20);
    setMobileTab('all');
    setZoomLevel(1);
    setAnimMode('discharge');
    setBoostTargetVoltage(12);
    setBoostEfficiency(88);
    setSystemEfficiencyPercent(90);
    setCableLengthM('1');
    setCableSectionMm2('4');
    setCableConductor('copper');
    setCableMaxDropPercent(3);
    setCableAmpacityA('');
    setEquipmentMaxFuseA('');
    setCopiedNotification(false);
  };

  const exportSvgAsPng = () => {
    if (!svgRef.current) return;
    const svgElement = svgRef.current;
    const svgString = new XMLSerializer().serializeToString(svgElement);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const blobURL = window.URL.createObjectURL(svgBlob);
    
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = svgElement.clientWidth * 2 || 1200;
        canvas.height = svgElement.clientHeight * 2 || 800;
        const context = canvas.getContext('2d');
        if (context) {
          context.fillStyle = '#090d16';
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          
          const png = canvas.toDataURL('image/png');
          const downloadLink = document.createElement('a');
          downloadLink.href = png;
          downloadLink.download = `schema_batterie_${seriesCount}S${parallelCount}P_${nominalTotalVoltage}V.png`;
          document.body.appendChild(downloadLink);
          downloadLink.click();
          document.body.removeChild(downloadLink);
          setCopiedNotification(true);
          setTimeout(() => setCopiedNotification(false), 3000);
        }
      } finally {
        window.URL.revokeObjectURL(blobURL);
      }
    };
    image.onerror = () => window.URL.revokeObjectURL(blobURL);
    image.src = blobURL;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased selection:bg-cyan-500 selection:text-slate-950 pb-20 md:pb-6">
      
      {/* Sticky Header */}
      <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40 px-4 py-3 flex items-center justify-between shadow-md">
        <div className="flex items-center space-x-2.5">
          <div className="bg-gradient-to-tr from-cyan-500 to-blue-600 p-2 rounded-xl shadow-lg shadow-cyan-500/20 text-slate-950">
            <BatteryCharging className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-white flex items-center gap-2">
              VoltCraft <span className="text-[10px] px-2 py-0.5 bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 rounded-full font-mono">12V / 24V</span>
            </h1>
            <p className="text-[11px] text-slate-400 hidden sm:block">Simulateur de pack batteries Série / Parallèle</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition-all shadow-sm"
            title="Réinitialiser"
            aria-label="Réinitialiser la simulation"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Réinitialiser</span>
          </button>
        </div>
      </header>

      {/* Mobile Navigation Tabs Bar */}
      <nav aria-label="Navigation du simulateur" className="md:hidden sticky top-[57px] z-30 border-b border-slate-800 bg-slate-900/95 px-3 py-2 shadow-lg backdrop-blur">
        <div role="group" className="-mx-1 flex gap-1 overflow-x-auto rounded-xl bg-slate-950 p-1 text-xs font-medium [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            onClick={() => setMobileTab('all')}
            aria-pressed={mobileTab === 'all'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'all' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Global
          </button>
          <button
            onClick={() => setMobileTab('config')}
            aria-pressed={mobileTab === 'config'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'config' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Réglages
          </button>
          <button
            onClick={() => setMobileTab('schema')}
            aria-pressed={mobileTab === 'schema'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'schema' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Schéma
          </button>
          <button
            onClick={() => setMobileTab('chart')}
            aria-pressed={mobileTab === 'chart'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'chart' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Courbe
          </button>
          <button
            onClick={() => setMobileTab('cost')}
            aria-pressed={mobileTab === 'cost'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'cost' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Coût
          </button>
          <button
            onClick={() => setMobileTab('boost')}
            aria-pressed={mobileTab === 'boost'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'boost' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Boost
          </button>
          <button
            onClick={() => setMobileTab('guide')}
            aria-pressed={mobileTab === 'guide'}
            className={`min-h-11 shrink-0 whitespace-nowrap rounded-lg px-3 py-2 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-400 ${
              mobileTab === 'guide' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
            }`}
          >
            Guide
          </button>
        </div>
      </nav>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 space-y-5">
        
        {/* GUIDE VIEW */}
        {mobileTab === 'guide' && (
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 sm:p-8 space-y-6 shadow-xl animate-fadeIn">
            <div className="border-b border-slate-800 pb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-cyan-400" /> Guide Pratique des Montages Série / Parallèle
                </h2>
                <p className="text-xs sm:text-sm text-slate-400 mt-1">
                  Principes fondamentaux pour concevoir des packs accumulateurs sécurisés.
                </p>
              </div>
              <button
                onClick={() => setMobileTab('all')}
                className="text-xs px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-cyan-400 rounded-lg border border-slate-700 font-medium"
              >
                Retour
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
              <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="font-semibold text-cyan-400 flex items-center gap-2">
                  <Layers className="w-4 h-4" /> Montage en Série (S)
                </h3>
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                  Relier le pôle <strong className="text-rose-400">Positif (+)</strong> d'un élément au pôle <strong className="text-slate-400">Négatif (-)</strong> du suivant.
                </p>
              </div>

              <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4 sm:p-5 space-y-3">
                <h3 className="font-semibold text-cyan-400 flex items-center gap-2">
                  <Layers className="w-4 h-4" /> Montage en Parallèle (P)
                </h3>
                <p className="text-slate-300 text-xs sm:text-sm leading-relaxed">
                  Relier tous les <strong className="text-rose-400">Positifs (+)</strong> ensemble et tous les <strong className="text-slate-400">Négatifs (-)</strong> ensemble.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* MAIN SIMULATOR INTERFACE */}
        {(mobileTab === 'all' || mobileTab === 'config' || mobileTab === 'schema' || mobileTab === 'chart' || mobileTab === 'cost' || mobileTab === 'boost') && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            
            {/* LEFT PANEL: CONFIGURATION */}
            <div className={`lg:col-span-5 space-y-4 ${mobileTab === 'schema' || mobileTab === 'chart' || mobileTab === 'cost' || mobileTab === 'boost' ? 'hidden lg:block' : ''}`}>
              
              <div className="rounded-2xl border border-cyan-500/20 bg-gradient-to-r from-slate-900 to-slate-950 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-400">Configuration du système</p>
                    <h2 className="mt-1 text-base font-bold text-white sm:text-lg">Construisez votre pack batterie</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-400">{`Définissez la ${unitLabel}, l’architecture et les équipements, puis vérifiez les protections.`}</p>
                  </div>
                  <span className="shrink-0 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-center">
                    <strong className="block text-sm font-bold text-cyan-300">{totalCells}</strong>
                    <span className="text-[10px] text-slate-400">éléments</span>
                  </span>
                </div>
                <div className="mt-4 grid grid-cols-4 gap-1.5 text-center text-[10px] font-medium text-slate-400">
                  <span className="rounded-lg bg-slate-800/80 px-1.5 py-2 text-cyan-300">{`1 · ${unitLabel}`}</span>
                  <span className="rounded-lg bg-slate-800/80 px-1.5 py-2">2 · Pack</span>
                  <span className="rounded-lg bg-slate-800/80 px-1.5 py-2">3 · Appareils</span>
                  <span className="rounded-lg bg-slate-800/80 px-1.5 py-2">4 · Protections</span>
                </div>
              </div>

              {/* Card 1: Battery & Cell selection */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Cpu className="w-4 h-4" /> {`1. Type de ${unitLabel} & Chimie`}
                  </h2>
                  <span className="text-[11px] text-slate-400 font-mono">Préréglage</span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5" htmlFor="voltcraft-field-01">
                      Modèle de batterie ou cellule
                    </label>
                    <select id="voltcraft-field-01"
                      value={selectedPresetId}
                      onChange={(e) => handlePresetChange(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500 transition-all"
                    >
                      {PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.nominalVoltage}V)
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                      {PRESETS.find(p => p.id === selectedPresetId)?.description}
                    </p>
                  </div>

                  {/* Toggle between 3D/Cylindrical and Prismatic view */}
                  <div className="flex items-center justify-between bg-slate-950/80 p-3 rounded-xl border border-slate-800">
                    <div className="flex items-center gap-2">
                      <Box className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-medium text-slate-300">Style visuel du schéma</span>
                    </div>
                    <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-700 text-xs">
                      <button
                        onClick={() => setIsCylindricalView(true)}
                        aria-pressed={isCylindricalView}
                        className={`px-2.5 py-1 rounded-md transition-all font-medium ${
                          isCylindricalView ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-300'
                        }`}
                      >
                        Cylindrique (Réaliste)
                      </button>
                      <button
                        onClick={() => setIsCylindricalView(false)}
                        aria-pressed={!isCylindricalView}
                        className={`px-2.5 py-1 rounded-md transition-all font-medium ${
                          !isCylindricalView ? 'bg-cyan-500 text-slate-950 shadow' : 'text-slate-300'
                        }`}
                      >
                        Prismatique
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-02">
                        Tension (V)
                      </label>
                      <input id="voltcraft-field-02"
                        type="number"
                        step="0.1"
                        min="1.2"
                        max="24"
                        value={unitVoltage}
                        disabled={selectedPresetId !== 'custom'}
                        onChange={(e) => setUnitVoltage(boundedNumber(e.target.value, 3.7, 1.2, 24))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 disabled:opacity-60 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    {selectedPresetId === 'custom' && (
                      <>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-26">Tension minimale par élément (V)</label>
                          <input id="voltcraft-field-26" type="number" min="0.1" max="24" step="0.01" value={minVoltage} onChange={(e) => setMinVoltage(boundedNumber(e.target.value, 0.1, 0.1, 24))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-27">Tension maximale par élément (V)</label>
                          <input id="voltcraft-field-27" type="number" min="0.1" max="24" step="0.01" value={maxVoltage} onChange={(e) => setMaxVoltage(boundedNumber(e.target.value, 0.1, 0.1, 24))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                        </div>
                      </>
                    )}
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-03">
                        Capacité (Ah)
                      </label>
                      <input id="voltcraft-field-03"
                        type="number"
                        step="0.5"
                        min="0.1"
                        max="1000"
                        value={unitCapacity}
                        onChange={(e) => setUnitCapacity(boundedNumber(e.target.value, 1, 0.1, 1000))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-depth-of-discharge">
                        Profondeur de décharge utilisable (%)
                      </label>
                      <input
                        id="voltcraft-depth-of-discharge"
                        type="number"
                        min="1"
                        max="100"
                        step="1"
                        value={usableDepthOfDischarge}
                        onChange={(e) => setUsableDepthOfDischarge(boundedNumber(e.target.value, 80, 1, 100))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                      <p className="mt-1 text-[10px] leading-relaxed text-slate-500">Valeur indicative : respecte la limite recommandée par le fabricant de la batterie.</p>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-04">
                        Coût unit. (€)
                      </label>
                      <input id="voltcraft-field-04"
                        type="number"
                        step="0.25"
                        min="0"
                        value={unitCellPrice}
                        onChange={(e) => setUnitCellPrice(boundedNumber(e.target.value, 0, 0, 1_000_000))}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-2 text-xs sm:text-sm text-white font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                      />
                    </div>
                  </div>
                  {!voltageRangeValid && (
                    <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                      Plage de tension invalide : vérifie que la tension minimale est inférieure ou égale à la tension nominale, elle-même inférieure ou égale à la tension maximale. Les calculs dépendant de cette plage sont suspendus.
                    </p>
                  )}
                </div>
              </div>

              {/* Card 2: Architecture & Connected Devices Manager */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Sliders className="w-4 h-4" /> 2. Architecture du pack
                  </h2>
                  <span className="text-xs text-cyan-400 font-mono font-bold">{seriesCount}S × {parallelCount}P</span>
                </div>

                {/* Series Control */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-medium text-slate-300">Montage Série (S)</span>
                    <span className="font-bold text-white bg-slate-800 px-2.5 py-0.5 rounded-lg border border-slate-700 text-sm">
                      {seriesCount}S
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setSeriesCount(Math.max(1, seriesCount - 1))}
                      aria-label="Diminuer le nombre de groupes en série"
                      disabled={seriesCount <= 1}
                      className="min-h-11 min-w-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 flex items-center justify-center font-bold text-lg text-slate-200 transition-all touch-manipulation disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      aria-label="Nombre de groupes en série"
                      min="1"
                      max="8"
                      value={seriesCount}
                      onChange={(e) => setSeriesCount(parseInt(e.target.value) || 1)}
                      className="flex-1 accent-cyan-500 h-2.5 bg-slate-800 rounded-lg cursor-pointer"
                    />
                    <button
                      onClick={() => setSeriesCount(Math.min(8, seriesCount + 1))}
                      aria-label="Augmenter le nombre de groupes en série"
                      disabled={seriesCount >= 8}
                      className="min-h-11 min-w-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 flex items-center justify-center font-bold text-lg text-slate-200 transition-all touch-manipulation disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>Tension : <strong className="text-white">{nominalTotalVoltage}V</strong></span>
                    <span>Max : 8S</span>
                  </div>
                </div>

                {/* Parallel Control */}
                <div className="space-y-2 pt-2 border-t border-slate-800/80">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-medium text-slate-300">Montage Parallèle (P)</span>
                    <span className="font-bold text-white bg-slate-800 px-2.5 py-0.5 rounded-lg border border-slate-700 text-sm">
                      {parallelCount}P
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setParallelCount(Math.max(1, parallelCount - 1))}
                      aria-label="Diminuer le nombre de branches en parallèle"
                      disabled={parallelCount <= 1}
                      className="min-h-11 min-w-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 flex items-center justify-center font-bold text-lg text-slate-200 transition-all touch-manipulation disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      -
                    </button>
                    <input
                      type="range"
                      aria-label="Nombre de branches en parallèle"
                      min="1"
                      max="10"
                      value={parallelCount}
                      onChange={(e) => setParallelCount(parseInt(e.target.value) || 1)}
                      className="flex-1 accent-cyan-500 h-2.5 bg-slate-800 rounded-lg cursor-pointer"
                    />
                    <button
                      onClick={() => setParallelCount(Math.min(10, parallelCount + 1))}
                      aria-label="Augmenter le nombre de branches en parallèle"
                      disabled={parallelCount >= 10}
                      className="min-h-11 min-w-11 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 border border-slate-700 flex items-center justify-center font-bold text-lg text-slate-200 transition-all touch-manipulation disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                  <div className="text-[11px] text-slate-400 flex justify-between">
                    <span>Capacité : <strong className="text-white">{totalCapacity} Ah</strong></span>
                    <span>Max : 10P</span>
                  </div>
                </div>

              </div>

              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Smartphone className="w-4 h-4" /> 3. Appareils et consommations
                  </h2>
                  <span className="text-xs text-cyan-400 font-mono font-bold">{loadPowerWatts} W</span>
                </div>

                {/* Connected Devices Rows Manager */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-cyan-400" /> Appareils adaptés ({devices.filter(d => d.enabled && d.quantity > 0).length})
                    </span>
                    <span className="text-xs font-mono text-cyan-400 font-bold">{loadPowerWatts} Watts Total</span>
                  </div>

                  <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
                    {devices.map((device) => (
                      <div 
                        key={device.id}
                        className={`p-2.5 rounded-xl border transition-all flex items-center justify-between gap-2 ${
                          device.enabled && device.quantity > 0
                            ? 'bg-slate-950/80 border-cyan-500/40 shadow-sm'
                            : 'bg-slate-950/30 border-slate-800 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                          <button
                            onClick={() => toggleDevice(device.id)}
                            aria-label={`${device.enabled && device.quantity > 0 ? 'Désactiver' : 'Activer'} ${device.name}`}
                            aria-pressed={device.enabled && device.quantity > 0}
                            className={`w-5 h-5 rounded-md border flex items-center justify-center transition-colors shrink-0 ${
                              device.enabled && device.quantity > 0 
                                ? 'bg-cyan-500 border-cyan-400 text-slate-950' 
                                : 'bg-slate-900 border-slate-700 text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </button>
                          <div className="truncate">
                            <span className="text-xs font-medium text-white block truncate">{device.name}</span>
                            <span className="text-[10px] text-slate-400 block font-mono">
                              {device.watts}W par unité
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center gap-1 bg-slate-900 px-2 py-1 rounded-lg border border-slate-700/80">
                            <input
                              type="number"
                              aria-label={`Puissance unitaire de ${device.name} en watts`}
                              min="1"
                              max="2000"
                              value={device.watts}
                              onChange={(e) => updateDeviceWatts(device.id, boundedNumber(e.target.value, 1, 1, 2000))}
                              className="w-10 bg-transparent text-xs text-cyan-300 font-bold text-center focus:outline-none"
                            />
                            <span className="text-[10px] text-slate-400">W</span>
                          </div>

                          <div className="flex items-center bg-slate-900 rounded-lg border border-slate-700/80 overflow-hidden">
                            <button
                              onClick={() => updateDeviceQuantity(device.id, device.quantity - 1)}
                              aria-label={`Diminuer la quantité de ${device.name}`}
                              disabled={device.quantity <= 0}
                              className="min-h-10 min-w-10 px-2 py-1 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              -
                            </button>
                            <span className="w-6 text-center text-xs font-bold text-white font-mono">{device.quantity}</span>
                            <button
                              onClick={() => updateDeviceQuantity(device.id, device.quantity + 1)}
                              aria-label={`Augmenter la quantité de ${device.name}`}
                              className="min-h-10 min-w-10 px-2 py-1 hover:bg-slate-800 text-slate-300 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleAddCustomDevice} className="pt-2 grid grid-cols-[minmax(0,1fr)_5rem_auto] gap-2">
                    <input
                      type="text"
                      aria-label="Nom du nouvel appareil"
                      placeholder="Nom de l'appareil"
                      value={newDeviceName}
                      onChange={(e) => setNewDeviceName(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                    <input
                      type="number"
                      aria-label="Puissance du nouvel appareil en watts"
                      min="1"
                      max="1000"
                      value={newDeviceWatts}
                      onChange={(e) => setNewDeviceWatts(boundedNumber(e.target.value, 10, 1, 1000))}
                      className="w-16 bg-slate-950 border border-slate-700 rounded-xl px-2 py-1.5 text-xs text-cyan-300 font-bold text-center focus:outline-none focus:ring-1 focus:ring-cyan-500"
                    />
                    <button
                      type="submit"
                      aria-label="Ajouter l'appareil à la simulation"
                      className="min-h-10 bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-950 px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[3]" /> Ajouter
                    </button>
                  </form>
                </div>

                {isOver24VLimit && (
                  <div className="bg-amber-500/15 border border-amber-500/30 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-semibold block text-amber-300">Attention : &gt; 24V nominal</strong>
                      Tension atteinte : <span className="underline font-bold">{nominalTotalVoltage}V</span>.
                    </div>
                  </div>
                )}

              </div>

              {/* BMS SIZING */}
              {(mobileTab === 'all' || mobileTab === 'config') && PRESETS.find(p => p.id === selectedPresetId)?.needsBms && (
              <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4" /> 3. Vérification du BMS
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-1">Renseigne uniquement les limites indiquées sur les fiches techniques du BMS et des éléments.</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-05">Chimie du BMS</label>
                    <select id="voltcraft-field-05" value={bmsChemistry} onChange={(e) => setBmsChemistry(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-2 py-2 text-white">
                      <option value="">Non renseignée</option>
                      {[...new Set(PRESETS.map(p => p.chemistry))].map(value => <option key={value} value={value}>{value}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-06">Groupes série BMS (S)</label>
                    <input id="voltcraft-field-06" type="number" min="1" step="1" placeholder="Ex. 4" value={bmsSeriesCount} onChange={(e) => setBmsSeriesCount(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-07">BMS continu max. (A)</label>
                    <input id="voltcraft-field-07" type="number" min="0.1" step="1" placeholder="Fiche BMS" value={bmsContinuousCurrentA} onChange={(e) => setBmsContinuousCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-08">BMS pointe max. (A)</label>
                    <input id="voltcraft-field-08" type="number" min="0.1" step="1" placeholder="Fiche BMS" value={bmsPeakCurrentA} onChange={(e) => setBmsPeakCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-09">Pointe demandée (A)</label>
                    <input id="voltcraft-field-09" type="number" min="0.1" step="1" placeholder="Mesure / fiche appareil" value={bmsPeakDemandA} onChange={(e) => setBmsPeakDemandA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-10">{`Courant max. ${unitLabel} (A)`}</label>
                    <input id="voltcraft-field-10" type="number" min="0.1" step="1" placeholder={`Par ${unitLabel}`} value={cellMaxDischargeCurrentA} onChange={(e) => setCellMaxDischargeCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-cell-discharge-rate">{`Décharge continue ${unitLabel} (C)`}</label>
                    <input id="voltcraft-cell-discharge-rate" type="number" min="0.1" step="0.1" placeholder="Fiche fabricant" value={cellMaxDischargeRateC} onChange={(e) => setCellMaxDischargeRateC(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    <p className="mt-1 text-[10px] text-slate-500">Courant calculé : capacité {unitLabel} (Ah) × taux C. Si les deux limites sont saisies, la plus faible est retenue.</p>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-25">{`Courant max. charge ${unitLabel} (A)`}</label>
                    <input id="voltcraft-field-25" type="number" min="0.1" step="0.1" placeholder={`Par ${unitLabel} · fiche fabricant`} value={cellMaxChargeCurrentA} onChange={(e) => setCellMaxChargeCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-11">Courant max. charge BMS (A)</label>
                    <input id="voltcraft-field-11" type="number" min="0.1" step="1" placeholder="Fiche BMS" value={bmsMaxChargeCurrentA} onChange={(e) => setBmsMaxChargeCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-12">Courant de charge prévu (A)</label>
                    <input id="voltcraft-field-12" type="number" min="0.1" step="1" placeholder="Chargeur" value={chargeCurrentDemandA} onChange={(e) => setChargeCurrentDemandA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-13">Tension min. BMS (V)</label>
                    <input id="voltcraft-field-13" type="number" min="0.1" step="0.1" placeholder="Fiche BMS" value={bmsMinVoltageV} onChange={(e) => setBmsMinVoltageV(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-14">Tension max. BMS (V)</label>
                    <input id="voltcraft-field-14" type="number" min="0.1" step="0.1" placeholder="Fiche BMS" value={bmsMaxVoltageV} onChange={(e) => setBmsMaxVoltageV(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                  </div>
                </div>
                {hasInvalidBmsInput && (
                  <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                    Une ou plusieurs valeurs BMS sont invalides et ne sont pas prises en compte. Saisis des nombres strictement positifs et un entier pour les groupes série.
                  </p>
                )}
                {voltageRangeValid ? (
                <>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Courant continu maximal estimé</span>
                    <strong className="text-base text-white">{maxLoadCurrent.toFixed(2)} A</strong>
                    <span className="block text-[10px] text-slate-400">À {curveMinTotalVoltage} V · nominal : {nominalLoadCurrent.toFixed(2)} A</span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">{`Limite ${unitLabelPlural} / groupe`}</span>
                    <strong className="text-base text-white">{bmsCalculation.cellGroupMaxCurrentA === null ? 'Inconnue' : `${bmsCalculation.cellGroupMaxCurrentA.toFixed(2)} A`}</strong>
                    <span className="block text-[10px] text-slate-400">{parallelCount}P × courant {unitLabel}</span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">{`Décharge continue des ${unitLabelPlural}`}</span>
                    <strong className="text-base text-white">{bmsCalculation.withinCellContinuousLimit === null ? 'Non vérifiée' : bmsCalculation.withinCellContinuousLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Limite BMS continu</span>
                    <strong className="text-base text-white">{bmsCalculation.withinBmsContinuousLimit === null ? 'Non vérifiée' : bmsCalculation.withinBmsContinuousLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Limite BMS en pointe</span>
                    <strong className="text-base text-white">{bmsCalculation.withinBmsPeakLimit === null ? 'Non vérifiée' : bmsCalculation.withinBmsPeakLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">{`Charge maximale des ${unitLabelPlural}`}</span>
                    <strong className="text-base text-white">{bmsCalculation.withinCellChargeLimit === null ? 'Non vérifiée' : bmsCalculation.withinCellChargeLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                    <span className="block text-[10px] text-slate-400">{bmsCalculation.cellGroupMaxChargeCurrentA === null ? `Courant ${unitLabel} inconnu` : bmsCalculation.cellGroupMaxChargeCurrentA.toFixed(2) + ' A · ' + parallelCount + 'P'}</span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Courant de charge BMS</span>
                    <strong className="text-base text-white">{bmsCalculation.withinBmsChargeLimit === null ? 'Non vérifié' : bmsCalculation.withinBmsChargeLimit ? 'Dans la limite' : 'Dépassé'}</strong>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Plage de tension BMS</span>
                    <strong className="text-base text-white">{bmsCalculation.voltageRangeCompatible === null ? 'Non vérifiée' : bmsCalculation.voltageRangeCompatible ? 'Couverte' : 'Incompatible'}</strong>
                    <span className="block text-[10px] text-slate-400">Pack : {curveMinTotalVoltage}–{curveMaxTotalVoltage} V</span>
                  </div>
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                    <span className="block text-[10px] text-slate-400">Compatibilité globale BMS</span>
                    <strong className="text-base text-white">{bmsCalculation.compatibility === null ? 'Non vérifiée' : bmsCalculation.compatibility ? 'Compatible' : 'Incompatible'}</strong>
                  </div>
                </div>
                <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 leading-relaxed">
                  {bmsCalculation.warning} Une valeur absente reste non vérifiée. Le courant continu suppose une charge à puissance constante et un rendement système de 90 %. Le courant de pointe doit être renseigné séparément : aucune marge arbitraire n'est appliquée.
                </p>
                </>
                ) : (
                  <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                    Vérification BMS suspendue : corrige d'abord la plage de tension de l'élément.
                  </p>
                )}
              </section>
              )}

              {/* MONOBLOC BATTERY CURRENT LIMITS */}
              {(mobileTab === 'all' || mobileTab === 'config') && isMonoblocPreset && (
                <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                  <div className="border-b border-slate-800 pb-3">
                    <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4" /> 3. Limites fabricant de la batterie
                    </h2>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Renseigne les courants continus indiqués sur la fiche technique de la batterie. Pour deux batteries en série, le courant est identique dans chaque batterie.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-300 mb-1" htmlFor="voltcraft-monobloc-discharge-current">Courant max. décharge batterie (A)</label>
                      <input id="voltcraft-monobloc-discharge-current" type="number" min="0.1" max="1000000" step="0.1" placeholder="Fiche fabricant" value={cellMaxDischargeCurrentA} onChange={(e) => setCellMaxDischargeCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1" htmlFor="voltcraft-monobloc-charge-current">Courant max. charge batterie (A)</label>
                      <input id="voltcraft-monobloc-charge-current" type="number" min="0.1" max="1000000" step="0.1" placeholder="Fiche fabricant" value={cellMaxChargeCurrentA} onChange={(e) => setCellMaxChargeCurrentA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                    <div>
                      <label className="block text-slate-300 mb-1" htmlFor="voltcraft-monobloc-charge-demand">Courant de charge prévu (A)</label>
                      <input id="voltcraft-monobloc-charge-demand" type="number" min="0.1" max="1000000" step="0.1" placeholder="Chargeur" value={chargeCurrentDemandA} onChange={(e) => setChargeCurrentDemandA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white" />
                    </div>
                  </div>
                  {hasInvalidBmsInput && (
                    <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                      Une ou plusieurs limites de courant de la batterie sont invalides. Saisis des nombres strictement positifs.
                    </p>
                  )}
                  {voltageRangeValid ? (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Courant continu maximal estimé</span>
                        <strong className="text-base text-white">{maxLoadCurrent.toFixed(2)} A</strong>
                        <span className="block text-[10px] text-slate-400">À {curveMinTotalVoltage} V</span>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Limite de décharge fabricant</span>
                        <strong className="text-base text-white">{bmsCalculation.withinCellContinuousLimit === null ? 'Non vérifiée' : bmsCalculation.withinCellContinuousLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                        <span className="block text-[10px] text-slate-400">{bmsCalculation.cellGroupMaxCurrentA === null ? 'Courant maximal non renseigné' : bmsCalculation.cellGroupMaxCurrentA.toFixed(2) + ' A'}</span>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Limite de charge fabricant</span>
                        <strong className="text-base text-white">{bmsCalculation.withinCellChargeLimit === null ? 'Non vérifiée' : bmsCalculation.withinCellChargeLimit ? 'Dans la limite' : 'Dépassée'}</strong>
                        <span className="block text-[10px] text-slate-400">{bmsCalculation.cellGroupMaxChargeCurrentA === null ? 'Courant maximal non renseigné' : bmsCalculation.cellGroupMaxChargeCurrentA.toFixed(2) + ' A'}</span>
                      </div>
                    </div>
                  ) : (
                    <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                      Vérification suspendue : corrige d'abord la plage de tension de la batterie.
                    </p>
                  )}
                  <p className="text-[11px] text-slate-400">Les valeurs absentes restent non vérifiées. Respecte les limites continues de la fiche fabricant ; les courants de démarrage et les pointes doivent être évalués séparément.</p>
                </section>
              )}

              {/* CABLE AND FUSE PRE-DIMENSIONING */}
              {(mobileTab === 'all' || mobileTab === 'config') && (
              <section className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Zap className="w-4 h-4" /> 4. Câble et protection électrique
                  </h2>
                  <p className="text-[11px] text-slate-400 mt-1">{voltageRangeValid ? `Pré-dimensionnement sur le courant maximal estimé à ${curveMinTotalVoltage} V : ${maxLoadCurrent.toFixed(2)} A (nominal : ${nominalLoadCurrent.toFixed(2)} A).` : 'Pré-dimensionnement suspendu : plage de tension invalide.'}</p>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-15">Longueur aller (m)</label>
                    <input id="voltcraft-field-15" type="number" min="0.1" max="1000" step="0.1" value={cableLengthM} onChange={(e) => setCableLengthM(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-16">Section (mm²)</label>
                    <input id="voltcraft-field-16" type="number" min="0.5" max="10000" step="0.5" value={cableSectionMm2} onChange={(e) => setCableSectionMm2(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-17">Conducteur</label>
                    <select id="voltcraft-field-17" value={cableConductor} onChange={(e) => setCableConductor(e.target.value as 'copper' | 'aluminium')} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500">
                      <option value="copper">Cuivre</option>
                      <option value="aluminium">Aluminium</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-18">Chute max. (%)</label>
                    <select id="voltcraft-field-18" value={cableMaxDropPercent} onChange={(e) => setCableMaxDropPercent(Number(e.target.value))} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500">
                      <option value={2}>2 %</option>
                      <option value={3}>3 %</option>
                      <option value={5}>5 %</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-19">Ampacité vérifiée (A)</label>
                    <input id="voltcraft-field-19" type="number" min="0.1" max="1000000" step="1" placeholder="Fiche câble / installation" value={cableAmpacityA} onChange={(e) => setCableAmpacityA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1" htmlFor="voltcraft-field-20">Fusible max. fabricant (A)</label>
                    <input id="voltcraft-field-20" type="number" min="0.1" max="1000000" step="1" placeholder="Optionnel" value={equipmentMaxFuseA} onChange={(e) => setEquipmentMaxFuseA(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500" />
                  </div>
                </div>

                {!voltageRangeValid ? (
                  <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">Calcul câble et fusible suspendu : corrige d'abord la plage de tension de l'élément.</p>
                ) : maxLoadCurrent <= 0 ? (
                  <p className="text-xs text-slate-400 bg-slate-950 rounded-xl p-3">Active au moins un appareil pour calculer le courant et la chute de tension.</p>
                ) : !cableInputsValid ? (
                  <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">Valeurs hors limites : longueur (0 à 1 000 m), section (0 à 10 000 mm²), ampacité et fusible (0 à 1 000 000 A). Les valeurs doivent être strictement positives lorsqu'elles sont renseignées.</p>
                ) : cableCalculation && fuseCalculation ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Chute de tension</span>
                        <strong className="text-base text-white">{cableCalculation.voltageDropV.toFixed(3)} V</strong>
                        <span className={`block text-[10px] ${cableCalculation.meetsVoltageDrop ? 'text-emerald-400' : 'text-amber-400'}`}>{cableCalculation.voltageDropPercent.toFixed(2)} % · {cableCalculation.meetsVoltageDrop ? 'Dans le seuil' : 'Seuil dépassé'}</span>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Pertes estimées</span>
                        <strong className="text-base text-white">{cableCalculation.estimatedLossW.toFixed(2)} W</strong>
                        <span className="block text-[10px] text-slate-400">À 20 °C, hors connexions</span>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Ampacité</span>
                        <strong className="text-base text-white">{cableCalculation.meetsAmpacity === null ? 'Inconnue' : cableCalculation.meetsAmpacity ? 'Conforme' : 'Dépassée'}</strong>
                        <span className="block text-[10px] text-slate-400">{cableAmpacityValue === undefined ? 'À vérifier sur fiche fabricant' : `Limite saisie : ${cableAmpacityValue} A`}</span>
                      </div>
                      <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
                        <span className="block text-[10px] text-slate-400">Fusible théorique min.</span>
                        <strong className="text-base text-white">{fuseCalculation.minimumStandardRatingA === null ? 'Hors plage' : `${fuseCalculation.minimumStandardRatingA} A`}</strong>
                        <span className={`block text-[10px] ${fuseCalculation.compatible === true ? 'text-emerald-400' : fuseCalculation.compatible === false ? 'text-rose-400' : 'text-amber-400'}`}>{fuseCalculation.compatible === true ? 'Limites saisies compatibles' : fuseCalculation.compatible === false ? 'Limite connue dépassée' : 'Compatibilité non vérifiée'}</span>
                      </div>
                    </div>
                    <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 leading-relaxed">
                      {fuseCalculation.warning} Une section suffisante en chute de tension ne garantit pas son ampacité. Renseigne une ampacité issue de la fiche du câble et de ses conditions réelles de pose. Ce calcul ne remplace pas une vérification normative.
                    </p>
                  </>
                ) : null}
              </section>
              )}
              </div>

            {/* RIGHT PANEL: RESULTS, CHARTS, COST ESTIMATION & SVG DIAGRAM */}
            <div className={`lg:col-span-7 space-y-5 ${mobileTab === 'config' ? 'hidden lg:block' : ''}`}>
              
              {/* TOP RIGHT: Results Dashboard KPI Cards */}
              {(mobileTab === 'all' || mobileTab === 'config' || mobileTab === 'schema' || mobileTab === 'chart' || mobileTab === 'cost' || mobileTab === 'boost') && (
              <section aria-labelledby="results-heading" className="relative overflow-hidden rounded-2xl border border-cyan-500/20 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-950 p-4 shadow-xl sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-cyan-400">Synthèse du dimensionnement</p>
                    <h2 id="results-heading" className="flex items-center gap-2 text-sm font-bold text-white sm:text-base">
                      <Zap aria-hidden="true" className="h-4 w-4 text-cyan-400" /> Résultats de votre pack
                    </h2>
                  </div>
                  <span className="rounded-lg border border-slate-700 bg-slate-950/80 px-2.5 py-1.5 text-xs font-mono text-slate-300">{totalCells} éléments · {seriesCount}S × {parallelCount}P</span>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <article className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:p-4 space-y-2">
                    <p className="text-[11px] font-medium text-slate-400">Tension nominale</p>
                    <p className="flex items-baseline gap-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{nominalTotalVoltage}<span className="text-sm font-semibold text-cyan-400">V</span></p>
                    <p className="text-[11px] leading-relaxed text-slate-400">{voltageRangeValid ? `${curveMinTotalVoltage} à ${curveMaxTotalVoltage} V` : 'Plage à corriger'}</p>
                  </article>
                  <article className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:p-4 space-y-2">
                    <p className="text-[11px] font-medium text-slate-400">Capacité totale</p>
                    <p className="flex items-baseline gap-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{totalCapacity}<span className="text-sm font-semibold text-cyan-400">Ah</span></p>
                    <p className="text-[11px] leading-relaxed text-slate-400">{parallelCount} branche{parallelCount > 1 ? 's' : ''} en parallèle</p>
                  </article>
                  <article className="min-w-0 rounded-xl border border-slate-800 bg-slate-950/70 p-3 sm:p-4 space-y-2">
                    <p className="text-[11px] font-medium text-slate-400">Énergie nominale</p>
                    <p className="flex items-baseline gap-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{totalEnergyWh >= 1000 ? (totalEnergyWh / 1000).toFixed(2) : totalEnergyWh}<span className="text-sm font-semibold text-cyan-400">{totalEnergyWh >= 1000 ? 'kWh' : 'Wh'}</span></p>
                    <p className="text-[11px] leading-relaxed text-slate-400">Utilisable estimée : {(batteryPack.usableEnergyWh * (systemEfficiencyPercent / 100)).toFixed(1)} Wh</p>
                  </article>
                  <article className="min-w-0 rounded-xl border border-cyan-400/40 bg-cyan-500/10 p-3 shadow-inner shadow-cyan-950/30 sm:p-4 space-y-2">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200"><Clock aria-hidden="true" className="h-3.5 w-3.5" /> Autonomie estimée</p>
                    <p className="text-2xl font-bold tracking-tight text-cyan-100 sm:text-3xl">{runtimeHours}<span className="text-sm">h</span> {runtimeMinutes}<span className="text-sm">min</span></p>
                    <p className="text-[11px] leading-relaxed text-cyan-300/80">Pour une charge de {loadPowerWatts} W</p>
                  </article>
                </div>
                  <div className="max-w-xs space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300" htmlFor="voltcraft-system-efficiency">Rendement système estimé (%)</label>
                    <input
                      id="voltcraft-system-efficiency"
                      type="number"
                      min="70"
                      max="100"
                      step="1"
                      value={systemEfficiencyPercent}
                      onChange={(e) => setSystemEfficiencyPercent(boundedNumber(e.target.value, 90, 70, 100))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <p className="text-[11px] leading-relaxed text-slate-500">Valeur par défaut : 90 %. Ce rendement s’applique au courant estimé, à l’énergie utilisable et à l’autonomie. Remplace-le par une valeur issue des fiches techniques si elle est connue.</p>
                  </div>
                <p className="text-[11px] leading-relaxed text-slate-500">Estimations théoriques : l’énergie réellement disponible dépend notamment des limites de décharge, du rendement et des conditions d’utilisation.</p>
              </section>
              )}

              {/* COST ESTIMATION SECTION */}
              {(mobileTab === 'all' || mobileTab === 'cost') && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Calculator className="w-4 h-4" /> Estimation du Coût de Fabrication du Pack
                  </h2>
                  <span className="text-xs text-cyan-400 font-mono font-bold">{totalPackCost.toFixed(2)} € Total</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-21">
                      {`Prix unitaire ${unitLabel} (€)`}
                    </label>
                    <input id="voltcraft-field-21"
                      type="number"
                      step="0.25"
                      min="0.1"
                      value={unitCellPrice}
                      onChange={(e) => setUnitCellPrice(boundedNumber(e.target.value, 0, 0, 1_000_000))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">{totalCells} {unitLabelPlural} × {unitCellPrice.toFixed(2)}€ = {totalCellsCost.toFixed(2)}€</span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1" htmlFor="voltcraft-field-22">
                      Boîtier & BMS (€)
                    </label>
                    <input id="voltcraft-field-22"
                      type="number"
                      step="1"
                      min="0"
                      value={bmsPrice}
                      onChange={(e) => setBmsPrice(boundedNumber(e.target.value, 0, 0, 1_000_000))}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-0.5 block">Protection & management</span>
                  </div>
                </div>

                <div className="bg-slate-950 border border-cyan-500/30 rounded-xl p-3.5 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 bg-cyan-500/10 text-cyan-400 rounded-lg">
                      <DollarSign className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs text-slate-400 font-medium block">Coût total estimé du pack</span>
                      <span className="text-lg font-extrabold text-white">{totalPackCost.toFixed(2)} €</span>
                    </div>
                  </div>
                  <div className="text-right font-mono text-xs text-cyan-400">
                    {totalEnergyWh > 0 ? `${(totalPackCost / (totalEnergyWh)).toFixed(2)} € / Wh` : ''}
                  </div>
                </div>
              </div>
              )}

              {/* STEP-UP / BOOST CONVERTER SOLUTION SECTION */}
              {(mobileTab === 'all' || mobileTab === 'boost') && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Cpu className="w-4 h-4" /> Convertisseur DC-DC · élévation ou abaissement de tension
                  </h2>
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-mono font-bold bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                    {converterMode}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-300 mb-1 font-medium" htmlFor="voltcraft-field-23">
                      Tension de sortie cible (V)
                    </label>
                    <input id="voltcraft-field-23"
                      type="number"
                      step="0.5"
                      min="3.3"
                      max="48"
                      value={boostTargetVoltage}
                      onChange={(e) => setBoostTargetVoltage(parseFloat(e.target.value) || 12)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">Tension pack actuelle : <strong className="text-cyan-400">{nominalTotalVoltage}V</strong></span>
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1 font-medium" htmlFor="voltcraft-field-24">
                      Rendement estimé du module (%)
                    </label>
                    <input id="voltcraft-field-24"
                      type="number"
                      step="1"
                      min="70"
                      max="98"
                      value={boostEfficiency}
                      onChange={(e) => setBoostEfficiency(parseFloat(e.target.value) || 88)}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-sm text-white font-bold focus:outline-none focus:ring-2 focus:ring-cyan-500"
                    />
                    <span className="text-[10px] text-slate-400 mt-1 block">Rendement typique DC-DC : 85% - 92%</span>
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2 gap-2">
                    <span className="text-xs font-semibold text-slate-300">Dimensionnement théorique</span>
                    <span className="text-xs font-bold text-cyan-300 font-mono">{loadPowerWatts} W</span>
                  </div>
                  {!voltageRangeValid ? (
                    <p role="alert" className="text-[11px] text-amber-300">Calcul du convertisseur suspendu : corrige d'abord la plage de tension de l'élément.</p>
                  ) : !converterInputsValid ? (
                    <p className="text-[11px] text-amber-300">Valeurs invalides : la tension cible doit être comprise entre 3,3 et 48 V et le rendement entre 70 et 98 %.</p>
                  ) : boostOutputPower <= 0 ? (
                    <p className="text-[11px] text-slate-400">Active au moins un appareil pour calculer les courants théoriques.</p>
                  ) : boostCalculation ? (
                    <>
                      <div className="grid grid-cols-2 gap-2 text-[11px]">
                        <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                          <span className="text-slate-400 block">Courant côté batterie à {curveMinTotalVoltage} V</span>
                          <strong className="text-white font-mono text-xs">{boostCalculation.inputCurrentA.toFixed(2)} A</strong>
                        </div>
                        <div className="bg-slate-900 p-2.5 rounded-lg border border-slate-800">
                          <span className="text-slate-400 block">Courant côté sortie</span>
                          <strong className="text-white font-mono text-xs">{boostCalculation.outputCurrentA.toFixed(2)} A</strong>
                        </div>
                      </div>
                      <p className="text-[11px] text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5 leading-relaxed">
                        {boostCalculation.warning} Le courant d'entrée est calculé à la tension minimale du pack. Vérifier aussi les courants de pointe, les protections et le refroidissement.
                      </p>
                    </>
                  ) : null}
                </div>
              </div>
              )}

              {/* DISCHARGE CURVE CHART (Recharts) - Single 'V' formatting & strict bounds */}
              {(mobileTab === 'all' || mobileTab === 'chart') && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <LineChartIcon className="w-4 h-4" /> Profil indicatif de décharge
                  </h2>
                  <span className="text-[11px] text-slate-400 font-mono">{voltageRangeValid ? `${curveMaxTotalVoltage}V → ${curveMinTotalVoltage}V` : 'Plage à corriger'}</span>
                </div>
                <p className="text-[11px] leading-relaxed text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                  {voltageRangeValid
                    ? 'Illustration théorique par interpolation entre les tensions minimale et maximale. Ce profil ne provient pas d’une courbe constructeur et ne prédit pas la tension réelle sous charge.'
                    : 'Courbe indisponible : corrige la plage de tension minimale, nominale et maximale dans le profil personnalisé.'}
                </p>

                {voltageRangeValid ? (
                <>
                <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 pt-4 h-[250px] sm:h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dischargeData} margin={{ top: 10, right: 15, left: -10, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                      <XAxis 
                        dataKey="time" 
                        stroke="#94a3b8" 
                        fontSize={11} 
                        tickLine={false} 
                      />
                      <YAxis 
                        stroke="#94a3b8" 
                        fontSize={11} 
                        domain={[curveMinTotalVoltage, curveMaxTotalVoltage]} 
                        tickLine={false}
                        allowDecimals={true}
                        tickFormatter={(val) => `${Number(val).toFixed(1)}V`}
                      />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#090d16', borderColor: '#334155', borderRadius: '10px', color: '#fff', fontSize: '12px' }}
                        formatter={(val: any) => [`${Number(val).toFixed(2)} V`, 'Tension']}
                        labelFormatter={(label) => `Temps : ${label}`}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="voltage" 
                        stroke="#38bdf8" 
                        strokeWidth={3} 
                        dot={{ r: 4, fill: '#0284c7' }} 
                        activeDot={{ r: 7, fill: '#f43f5e' }} 
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
                  <span>Pleine charge : {curveMaxTotalVoltage}V &bull; Coupure basse : {curveMinTotalVoltage}V</span>
                  <span className="text-cyan-400 font-medium">Décharge sous {loadPowerWatts}W</span>
                </div>
                </>
                ) : (
                  <p role="alert" className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3">
                    Profil de décharge suspendu tant que la plage de tension n'est pas valide.
                  </p>
                )}
              </div>
              )}

              {/* BOTTOM RIGHT: STRICTLY CORRECTED SVG DIAGRAM */}
              {(mobileTab === 'all' || mobileTab === 'schema') && (
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl space-y-4">
                <div className="flex flex-wrap items-center justify-between border-b border-slate-800 pb-3 gap-2">
                  <h2 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-cyan-400 flex items-center gap-2">
                    <Layers className="w-4 h-4" /> 3. Schéma Électrique {isCylindricalView ? 'Cellules 18650' : 'Prismatique'} ({seriesCount}S × {parallelCount}P)
                  </h2>
                  
                  <div className="flex items-center space-x-2">
                    <div className="flex items-center bg-slate-950 border border-slate-700/80 rounded-xl p-1 space-x-1">
                      <button
                        onClick={() => setZoomLevel(Math.max(0.4, zoomLevel - 0.15))}
                        className="p-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition-colors touch-manipulation"
                        title="Dézoomer"
                        aria-label="Dézoomer le schéma"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-mono px-1 text-cyan-400">{(zoomLevel * 100).toFixed(0)}%</span>
                      <button
                        onClick={() => setZoomLevel(Math.min(1.8, zoomLevel + 0.15))}
                        className="p-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition-colors touch-manipulation"
                        title="Zoomer"
                        aria-label="Zoomer le schéma"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setZoomLevel(1)}
                        className="p-1.5 hover:bg-slate-800 text-slate-300 rounded-lg transition-colors touch-manipulation"
                        title="Réinitialiser"
                        aria-label="Réinitialiser le zoom du schéma"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <button
                      onClick={exportSvgAsPng}
                      className="flex items-center gap-1.5 px-3 py-2 bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-slate-950 text-xs font-bold rounded-xl transition-all shadow-sm touch-manipulation"
                    >
                      <Download className="w-3.5 h-3.5" /> <span className="hidden sm:inline">Exporter</span> PNG
                    </button>
                  </div>
                </div>

                {copiedNotification && (
                  <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs px-3 py-2 rounded-xl flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" /> Schéma exporté avec succès en PNG !
                  </div>
                )}

                {/* ANIMATION CONTROL BAR */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-cyan-400" /> Animation Flux Courant :
                  </span>
                  <div className="flex bg-slate-900 p-1 rounded-lg border border-slate-700 text-xs">
                    <button
                      onClick={() => setAnimMode('discharge')}
                      aria-pressed={animMode === 'discharge'}
                      className={`min-h-10 px-3 py-1 rounded-md transition-all font-medium flex items-center gap-1 ${
                        animMode === 'discharge' ? 'bg-cyan-500 text-slate-950 font-bold shadow' : 'text-slate-300'
                      }`}
                    >
                      <span>⚡ Décharge</span>
                    </button>
                    <button
                      onClick={() => setAnimMode('charge')}
                      aria-pressed={animMode === 'charge'}
                      className={`min-h-10 px-3 py-1 rounded-md transition-all font-medium flex items-center gap-1 ${
                        animMode === 'charge' ? 'bg-amber-500 text-slate-950 font-bold shadow' : 'text-slate-300'
                      }`}
                    >
                      <span>🔋 Charge</span>
                    </button>
                    <button
                      onClick={() => setAnimMode('off')}
                      aria-pressed={animMode === 'off'}
                      className={`min-h-10 px-3 py-1 rounded-md transition-all font-medium ${
                        animMode === 'off' ? 'bg-slate-700 text-white font-bold shadow' : 'text-slate-400'
                      }`}
                    >
                      Arrêté
                    </button>
                  </div>
                </div>

                {/* LEGEND BAR */}
                <div className="bg-slate-950/80 border border-slate-800/80 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-300">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-cyan-400" /> Légende :
                  </span>
                  <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-rose-500 inline-block shadow"></span>
                      <span>Rail Positif (+) Rouge</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full bg-sky-500 inline-block shadow"></span>
                      <span>Rail négatif / sortie (-) Bleu</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-4 h-2 bg-amber-400 rounded-sm inline-block opacity-90"></span>
                      <span>Ponts Série (Orange)</span>
                    </div>
                  </div>
                </div>

                {/* SVG Container */}
                <div role="region" aria-label="Schéma électrique défilant" tabIndex={0} className="bg-slate-950 border border-slate-800 rounded-xl p-2 sm:p-4 overflow-auto max-h-[500px] sm:max-h-[580px] flex items-start justify-start relative shadow-inner w-full touch-pan-x touch-pan-y focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500">
                  
                  <div className="w-max min-w-full flex justify-start items-start py-2">
                    <svg
                      role="img"
                      aria-label={`Schéma de principe d'un pack de batteries ${seriesCount} en série et ${parallelCount} en parallèle, tension nominale ${nominalTotalVoltage} volts.`}
                      ref={svgRef}
                      width={Math.max(620, parallelCount * (isCylindricalView ? 65 : 120) + 180)}
                      height={Math.max(420, seriesCount * (isCylindricalView ? 141 : 83) + 120)}
                      viewBox={`0 0 ${Math.max(620, parallelCount * (isCylindricalView ? 65 : 120) + 180)} ${Math.max(420, seriesCount * (isCylindricalView ? 141 : 83) + 120)}`}
                      className="font-sans select-none max-w-none h-auto shrink-0"
                      style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'center', transition: 'transform 0.2s ease' }}
                    >
                      <defs>
                        <style>{`
                          @keyframes flowAnim {
                            from { stroke-dashoffset: 24; }
                            to { stroke-dashoffset: 0; }
                          }
                          @keyframes flowAnimRev {
                            from { stroke-dashoffset: 0; }
                            to { stroke-dashoffset: 24; }
                          }
                          .anim-discharge {
                            stroke-dasharray: 6 6;
                            animation: flowAnim 0.8s linear infinite;
                          }
                          .anim-charge {
                            stroke-dasharray: 6 6;
                            animation: flowAnimRev 0.8s linear infinite;
                          }
                          @media (prefers-reduced-motion: reduce) {
                            .anim-discharge, .anim-charge { animation: none; }
                          }
                        `}</style>
                        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
                          <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1e293b" strokeWidth="0.5" />
                        </pattern>
                        <linearGradient id="cellWrapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#0369a1" />
                          <stop offset="25%" stopColor="#0ea5e9" />
                          <stop offset="50%" stopColor="#38bdf8" />
                          <stop offset="75%" stopColor="#0284c7" />
                          <stop offset="100%" stopColor="#0369a1" />
                        </linearGradient>
                        <linearGradient id="metalCapGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#94a3b8" />
                          <stop offset="50%" stopColor="#f8fafc" />
                          <stop offset="100%" stopColor="#64748b" />
                        </linearGradient>
                      </defs>
                      <rect width="100%" height="100%" fill="#090d16" rx="12" />
                      <rect width="100%" height="100%" fill="url(#grid)" rx="12" />

                      {(() => {
                        const startX = 100;
                        const startY = 70;
                        const cellWidth = isCylindricalView ? 36 : 78;
                        const cellHeight = isCylindricalView ? 96 : 48;
                        const colGap = isCylindricalView ? 28 : 35;
                        const rowGap = isCylindricalView ? 45 : 35;

                        const elements = [];

                        for (let s = 0; s < seriesCount; s++) {
                          const y = startY + s * (cellHeight + rowGap);
                          const leftX = startX + cellWidth / 2;
                          const rightX = startX + (parallelCount - 1) * (cellWidth + colGap) + cellWidth / 2;
                          const topBusY = y;
                          const bottomBusY = y + cellHeight;

                          elements.push(
                            <line
                              key={`bus-pos-${s}`}
                              x1={leftX}
                              y1={topBusY}
                              x2={rightX}
                              y2={topBusY}
                              stroke="#f43f5e"
                              strokeWidth="4"
                              className={animMode === 'discharge' ? 'anim-discharge' : animMode === 'charge' ? 'anim-charge' : ''}
                            />
                          );

                          elements.push(
                            <line
                              key={`bus-neg-${s}`}
                              x1={leftX}
                              y1={bottomBusY}
                              x2={rightX}
                              y2={bottomBusY}
                              stroke="#38bdf8"
                              strokeWidth="4"
                              className={animMode === 'discharge' ? 'anim-discharge' : animMode === 'charge' ? 'anim-charge' : ''}
                            />
                          );

                          if (s < seriesCount - 1) {
                            const nextRowTopY = startY + (s + 1) * (cellHeight + rowGap);
                            const jumperX = rightX + 25;
                            elements.push(
                              <g key={`series-jumper-${s}`}>
                                <path
                                  d={`M ${rightX} ${bottomBusY} 
                                     L ${jumperX} ${bottomBusY}
                                     L ${jumperX} ${nextRowTopY}
                                     L ${rightX} ${nextRowTopY}`}
                                  fill="none"
                                  stroke="#f59e0b"
                                  strokeWidth="4"
                                  strokeLinejoin="round"
                                  className={animMode === 'discharge' ? 'anim-discharge' : animMode === 'charge' ? 'anim-charge' : ''}
                                />
                                <circle cx={jumperX} cy={(bottomBusY + nextRowTopY) / 2} r="3" fill="#fbbf24" />
                              </g>
                            );
                          }

                          for (let p = 0; p < parallelCount; p++) {
                            const x = startX + p * (cellWidth + colGap);
                            const cellName = `${s + 1}.${p + 1}`;

                            if (isCylindricalView) {
                              elements.push(
                                <g key={`cell-realistic-${s}-${p}`}>
                                  <rect x={x + 2} y={y + 3} width={cellWidth - 4} height="4" rx="1.5" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="0.6" />
                                  <rect x={x} y={y + 7} width={cellWidth} height={cellHeight - 14} rx="3" fill="url(#cellWrapGrad)" stroke="#0284c7" strokeWidth="1.2" />
                                  
                                  <text x={x + cellWidth / 2} y={y + cellHeight / 2 - 5} fill="#ffffff" fontSize="7.5" fontWeight="bold" textAnchor="middle">18650</text>
                                  <text x={x + cellWidth / 2} y={y + cellHeight / 2 + 5} fill="#e0f2fe" fontSize="7" fontWeight="600" textAnchor="middle">{cellName}</text>
                                  <text x={x + cellWidth / 2} y={y + cellHeight / 2 + 15} fill="#bae6fd" fontSize="6" textAnchor="middle">3.7V</text>

                                  <rect x={x + cellWidth / 2 - 5} y={y} width="10" height="3" rx="1" fill="url(#metalCapGrad)" stroke="#64748b" strokeWidth="0.6" />
                                  <circle cx={x + cellWidth / 2} cy={y + 1.5} r="1.5" fill="#f43f5e" />

                                  <rect x={x + cellWidth / 2 - 7} y={y + cellHeight - 3} width="14" height="3" rx="1" fill="#334155" stroke="#64748b" strokeWidth="0.6" />
                                </g>
                              );
                            } else {
                              elements.push(
                                <g key={`cell-prism-${s}-${p}`}>
                                  <rect x={x} y={y} width={cellWidth} height={cellHeight} rx="6" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
                                  <text x={x + cellWidth / 2} y={y + 18} fill="#ffffff" fontSize="9" fontWeight="bold" textAnchor="middle">{cellName}</text>
                                  <text x={x + cellWidth / 2} y={y + 32} fill="#94a3b8" fontSize="7.5" textAnchor="middle">{unitVoltage}V</text>
                                </g>
                              );
                            }
                          }
                        }

                        // Main Output +
                        const firstRowLeftX = startX + cellWidth / 2;
                        const firstRowTopY = startY;
                        elements.push(
                          <g key="output-positive">
                            <line x1={firstRowLeftX - 45} y1={firstRowTopY} x2={firstRowLeftX} y2={firstRowTopY} stroke="#f43f5e" strokeWidth="4.5" />
                            <circle cx={firstRowLeftX - 45} cy={firstRowTopY} r="8" fill="#f43f5e" />
                            <text x={firstRowLeftX - 45} y={firstRowTopY + 4} fill="#ffffff" fontSize="10" fontWeight="bold" textAnchor="middle">+</text>
                            <text x={firstRowLeftX - 55} y={firstRowTopY - 10} fill="#f43f5e" fontSize="11" fontWeight="bold">SORTIE +</text>
                          </g>
                        );

                        // Main Output -
                        const lastRowIdx = seriesCount - 1;
                        const lastRowLeftX = startX + cellWidth / 2;
                        const lastRowBottomY = startY + lastRowIdx * (cellHeight + rowGap) + cellHeight;
                        elements.push(
                          <g key="output-negative">
                            <line x1={lastRowLeftX - 45} y1={lastRowBottomY} x2={lastRowLeftX} y2={lastRowBottomY} stroke="#38bdf8" strokeWidth="4.5" />
                            <circle cx={lastRowLeftX - 45} cy={lastRowBottomY} r="8" fill="#0ea5e9" />
                            <text x={lastRowLeftX - 45} y={lastRowBottomY + 4} fill="#ffffff" fontSize="10" fontWeight="bold" textAnchor="middle">-</text>
                            <text x={lastRowLeftX - 55} y={lastRowBottomY + 22} fill="#38bdf8" fontSize="11" fontWeight="bold">SORTIE -</text>
                          </g>
                        );

                        return elements;
                      })()}
                    </svg>
                  </div>
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-400 px-1 pt-0.5">
                  <span>Schéma de principe série/parallèle uniquement : protections, BMS, équilibrage et détails de raccordement non représentés.</span>
                  <span className="text-cyan-400 font-medium">{nominalTotalVoltage}V &bull; {totalCapacity}Ah</span>
                </div>
              </div>
              )}

            </div>

          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 py-3.5 px-4 text-center text-xs text-slate-400">
        <p>VoltCraft Simulateur de Batteries S/P &bull; Courbe de décharge bornée et sans doublon d'unité</p>
      </footer>
    </div>
  );
}
