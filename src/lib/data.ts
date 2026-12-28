import snapshotJson from "@/data/snapshot.json";
import { deskPulse, scoreCreators } from "./score";
import type { Snapshot } from "./types";

export function getSnapshot(): Snapshot {
  return snapshotJson as Snapshot;
}

export function getDesk() {
  const snapshot = getSnapshot();
  return {
    snapshot,
    pulse: deskPulse(snapshot),
    board: scoreCreators(snapshot),
  };
}
