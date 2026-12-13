import type { Eye, Listing } from "./types";

export const eyeFields = [
  ["sphere", "Sphere (SPH)", -30, 30, 0.25], ["cylinder", "Cylinder (CYL)", -15, 15, 0.25],
  ["axis", "Axis", 1, 180, 1], ["add", "Addition (ADD)", 0.25, 5, 0.25],
] as const;

export type DraftEye = Record<keyof Eye, number | null>;
export type Eyes = { right: DraftEye; left: DraftEye };
export const emptyEyes: Eyes = {
  right: { sphere: null, cylinder: null, axis: null, add: null },
  left: { sphere: null, cylinder: null, axis: null, add: null },
};
export type RxScan = { eyes: Eyes; warnings: string[] };
export const opticalTypes = ["Single vision", "Progressive", "Bifocal"] as const;
export type Prescription = {
  right: Eye; left: Eye; lens_type: typeof opticalTypes[number]; has_prism: boolean; confirmed: true;
};
export type PrivatePrescription = { prescription: Prescription | null; confirmed_at: string | null };

export const dimensions = [
  ["lens_width", "Lens width", 20, 85], ["bridge", "Bridge width", 6, 40],
  ["temple_length", "Temple length", 70, 190], ["frame_width", "Total frame width", 65, 200],
  ["lens_height", "Lens height", 12, 85],
] as const;
export type Dimension = typeof dimensions[number][0];
export type Measurements = Partial<Record<Dimension, number | null>>;
export type Measurement = { value: number; source: "manual" | "arm_marking" | "photo_estimate"; uncertainty_mm: number | null };
export type RecordedMeasurements = Partial<Record<Dimension, Measurement>>;
export type FrameDetails = { dimensions: RecordedMeasurements; colour: string | null };
export type ComfortableFrame = Measurements & { label: string };
export type FrameInput = Measurements & { colour: string | null; scan_id: string | null; keep_asset: boolean; share_try_on: boolean };
export type Box = [number, number, number, number];
export type FrameScan = {
  measurements: RecordedMeasurements; warnings: string[]; scan_id: string | null; has_asset: boolean;
  shape: string | null; colour: string | null;
  overlay: { image_size: [number, number]; outline: Box; lenses: [Box, Box] } | null;
};
export type Compatibility = "potential" | "incompatible" | "new_lenses" | "unknown";
export type RecommendedListing = Listing & { compatibility: Compatibility };
export const matchLabels: Record<Compatibility, [string, string]> = {
  potential: ["Potential match", "The reported powers match yours on paper. An optician must verify the lenses, their alignment and the fit before you reuse them."],
  incompatible: ["Different prescription", "The reported lens type or powers differ from yours. Ask an optician whether the frame can take new lenses."],
  new_lenses: ["Needs new lenses", "This is a frame-only listing. Ask an optician whether it can take lenses made for you."],
  unknown: ["Compatibility unknown", "There isn’t enough confirmed information to compare these lenses safely."],
};
