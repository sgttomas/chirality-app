export interface PinFiles {
  cargoToml: string;
  cargoLock: string;
  npmPackage: string;
  npmLock: string;
}

export function readEnginePins(files: PinFiles): { revision: string; crates: string[] };
