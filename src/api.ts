import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AmbientMode,
  AncAutomationMode,
  AudioSink,
  AudioTelemetry,
  CustomEqProfile,
  DeviceState,
  EqPreset,
  PairedDevice,
  Q30AncScene,
  TransparencyMode,
  WiredEqStatus,
  WiredFilter,
} from "./types";

export interface SetAmbientParams {
  mode: AmbientMode;
  anc_automation: AncAutomationMode;
  anc_manual_level: number;
  transparency_mode: TransparencyMode;
  wind_noise_suppression: boolean;
  environment_detection: boolean;
  transport_scene: number;
  q30_scene: Q30AncScene;
}

export type DeviceSettingUpdate =
  | { kind: "ldac"; enabled: boolean }
  | { kind: "dual_connection"; enabled: boolean }
  | { kind: "gaming_mode"; enabled: boolean }
  | { kind: "wear_detection"; enabled: boolean }
  | { kind: "surround_3d"; enabled: boolean }
  | { kind: "leaky_compensation"; enabled: boolean }
  | { kind: "sidetone"; enabled: boolean }
  | { kind: "touch_tone"; enabled: boolean }
  | { kind: "in_ear_beep"; enabled: boolean }
  | { kind: "low_battery_alert"; enabled: boolean }
  | { kind: "auto_power_off"; enabled: boolean; index: number }
  | { kind: "hearing_protect"; enabled: boolean; db_limit: number };

export interface TouchControlUpdate {
  side: "left" | "right";
  gesture: "single" | "double" | "triple" | "long";
  enabled: boolean;
  action: number;
  single_ear_enabled: boolean;
  single_ear_action: number;
}

export const api = {
  listDevices: () => invoke<PairedDevice[]>("list_devices"),
  connectDevice: (mac: string) => invoke<DeviceState>("connect_device", { mac }),
  disconnectDevice: () => invoke<void>("disconnect_device"),
  refreshState: () => invoke<DeviceState>("refresh_state"),
  getAudioTelemetry: (mac: string) => invoke<AudioTelemetry>("get_audio_telemetry", { mac }),
  setDefaultAudioOutput: (mac: string) => invoke<void>("set_default_audio_output", { mac }),
  setAmbientSound: (params: SetAmbientParams) =>
    invoke<DeviceState>("set_ambient_sound", { params }),
  setEq: (presetId: number, bandsDb: number[]) =>
    invoke<DeviceState>("set_eq", { presetId, bandsDb }),
  setTouchControl: (update: TouchControlUpdate) =>
    invoke<DeviceState>("set_touch_control", { update }),
  setAncCycle: (anc: boolean, transparency: boolean, normal: boolean) =>
    invoke<DeviceState>("set_anc_cycle", { anc, transparency, normal }),
  setDeviceSetting: (setting: DeviceSettingUpdate) =>
    invoke<DeviceState>("set_device_setting", { setting }),
  getOfficialPresets: () => invoke<EqPreset[]>("get_official_presets"),
  listCustomEqs: () => invoke<CustomEqProfile[]>("list_custom_eqs"),
  saveCustomEq: (name: string, bandsDb: number[]) =>
    invoke<CustomEqProfile>("save_custom_eq", { name, bandsDb }),
  deleteCustomEq: (id: string) => invoke<CustomEqProfile[]>("delete_custom_eq", { id }),
  listAudioSinks: () => invoke<AudioSink[]>("list_audio_sinks"),
  applyWiredEq: (targetSink: string, preampDb: number, filters: WiredFilter[]) =>
    invoke<WiredEqStatus>("apply_wired_eq", { targetSink, preampDb, filters }),
  stopWiredEq: () => invoke<void>("stop_wired_eq"),
  getWiredEqStatus: () => invoke<WiredEqStatus>("get_wired_eq_status"),
  onDeviceState: (cb: (state: DeviceState) => void): Promise<UnlistenFn> =>
    listen<DeviceState>("device-state", (e) => cb(e.payload)),
  onDeviceDisconnected: (cb: (mac: string) => void): Promise<UnlistenFn> =>
    listen<string>("device-disconnected", (e) => cb(e.payload)),
};
