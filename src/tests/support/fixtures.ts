export const FIXED_NOW = new Date("2024-03-10T15:00:00.000Z");

export interface RawPoint {
  secs: number;
  nanos: number;
  val: number | string | number[];
  severity: number;
  status: number;
}

export function rawPoint(isoTime: string, val: RawPoint["val"], extra: Partial<RawPoint> = {}): RawPoint {
  const ms = new Date(isoTime).getTime();
  return { secs: Math.floor(ms / 1000), nanos: (ms % 1000) * 1e6, val, severity: 0, status: 0, ...extra };
}

export function rawData(pvName: string, points: RawPoint[]) {
  return [{ meta: { name: pvName, PREC: "3" }, data: points }];
}

export function rawMetadata(pvName: string, extra: Record<string, string> = {}) {
  return {
    pvName,
    DBRType: "DBR_SCALAR_DOUBLE",
    NELM: "1",
    PREC: "3.0",
    EGU: "mA",
    scalar: "true",
    applianceIdentity: "appliance0",
    computedEventRate: "0.1",
    hostname: "ioc-01",
    paused: "false",
    samplingMethod: "MONITOR",
    samplingPeriod: "1.0",
    ...extra,
  };
}
