import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import { WINDOW_END, WINDOW_START } from "./time";

export interface ViewerConfig {
  pvs: string[];
  from: string;
  to: string;
  ref: string;
}

export const plainLink = (parameters: string[]): string => `/?${parameters.join("&")}`;

export const compressedLink = (parameters: string[]): string =>
  `/?pvConfig=${compressToEncodedURIComponent(parameters.join("&"))}`;

export const inTestWindow = (...pvs: string[]): string[] => [
  ...pvs.map((pv) => `pv=${pv}`),
  `from=${WINDOW_START.toJSON()}`,
  `to=${WINDOW_END.toJSON()}`,
  `ref=${WINDOW_START.toJSON()}`,
];

export function readConfig(address: string): ViewerConfig | null {
  const compressed = new URL(address).searchParams.get("pvConfig");
  if (compressed === null) {
    return null;
  }
  const text = decompressFromEncodedURIComponent(compressed.replace(/ /g, "+"));
  if (!text) {
    throw new Error(`pvConfig cannot be decompressed: ${compressed}`);
  }
  const parameters = new URLSearchParams(text);
  return {
    pvs: parameters.getAll("pv"),
    from: parameters.get("from") ?? "",
    to: parameters.get("to") ?? "",
    ref: parameters.get("ref") ?? "",
  };
}
