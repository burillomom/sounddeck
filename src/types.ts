export type DeviceModel = "liberty4_nc" | "life_q30" | "life_q30_cc";
export type WiredModel = "kuba_disco" | "arcano_shp80" | "trn_conch";
export type AnyDeviceModel = DeviceModel | WiredModel;

export interface WiredHeadphone {
  id: WiredModel;
  name: string;
  shortName: string;
  subtitle: string;
  badge: string;
}

export const WIRED_HEADPHONES: WiredHeadphone[] = [
  {
    id: "kuba_disco",
    name: "Kuba Disco",
    shortName: "Kuba Disco",
    subtitle: "Over-ear fechado · PipeWire EQ",
    badge: "CABEADO",
  },
  {
    id: "arcano_shp80",
    name: "Arcano SHP80",
    shortName: "Arcano SHP80",
    subtitle: "Over-ear semi-aberto · PipeWire EQ",
    badge: "CABEADO",
  },
  {
    id: "trn_conch",
    name: "TRN Conch",
    shortName: "TRN Conch",
    subtitle: "In-ear · 3 bocais · PipeWire EQ",
    badge: "CABEADO",
  },
];

export interface AudioSink {
  name: string;
  description: string;
  is_default: boolean;
}

export interface WiredFilter {
  filter_type: "PK" | "LSC" | "HSC";
  fc: number;
  gain: number;
  q: number;
}

export interface WiredEqStatus {
  active: boolean;
  target_sink: string | null;
  preamp_db: number;
  filter_count: number;
}

export type AmbientMode = "anc" | "transparency" | "normal";
export type AncAutomationMode = "manual" | "adaptive" | "transportation";
export type TransparencyMode = "fully_transparent" | "vocal_mode";
export type Q30AncScene = "transport" | "outdoor" | "indoor";

export interface PairedDevice {
  mac: string;
  name: string;
  model: DeviceModel;
  model_code: string;
  spp_uuid: string;
  bt_connected: boolean;
  rfcomm_connected: boolean;
  bt_battery_pct: number | null;
}

export interface TouchSlot {
  enabled: boolean;
  action: number;
  single_ear_enabled: boolean;
  single_ear_action: number;
}

export interface TouchControls {
  left_single: TouchSlot;
  right_single: TouchSlot;
  left_double: TouchSlot;
  right_double: TouchSlot;
  left_long: TouchSlot;
  right_long: TouchSlot;
  left_triple: TouchSlot;
  right_triple: TouchSlot;
  cycle_anc: boolean;
  cycle_trans: boolean;
  cycle_normal: boolean;
  single_cycle_anc: boolean;
  single_cycle_trans: boolean;
  single_cycle_normal: boolean;
}

export interface EqState {
  preset_id: number;
  is_custom: boolean;
  bands_db: number[];
}

export interface AmbientState {
  mode: AmbientMode;
  anc_automation: AncAutomationMode;
  anc_manual_level: number;
  anc_auto_level: number;
  transparency_mode: TransparencyMode;
  wind_noise_suppression: boolean;
  wind_detected: boolean;
  environment_detection: boolean;
  transport_scene: number;
  q30_scene: Q30AncScene;
  q30_custom_anc: number;
}

export interface BatteryState {
  is_tws: boolean;
  left_level: number;
  right_level: number;
  case_level: number | null;
  left_charging: boolean;
  right_charging: boolean;
  single_level: number;
  single_charging: boolean;
}

export interface DeviceCapabilities {
  has_tws_battery: boolean;
  has_adaptive_anc: boolean;
  has_wind_suppression: boolean;
  has_transparency_modes: boolean;
  has_touch_controls: boolean;
  has_ldac: boolean;
  has_dual_connection: boolean;
  has_gaming_mode: boolean;
  has_wear_detection: boolean;
  has_surround_3d: boolean;
  has_leaky_compensation: boolean;
  has_sidetone: boolean;
  has_hearing_protect: boolean;
  has_auto_power_off: boolean;
  has_prompt_tones: boolean;
}

export interface DeviceSettings {
  ldac: boolean;
  dual_connection: boolean;
  gaming_mode: boolean;
  wear_detection: boolean;
  surround_3d: boolean;
  leaky_compensation: boolean;
  sidetone: boolean;
  hearing_protect_enabled: boolean;
  hearing_protect_db: number;
  auto_power_off_enabled: boolean;
  auto_power_off_index: number;
  touch_tone: boolean;
  in_ear_beep: boolean;
  low_battery_alert: boolean;
}

export interface DeviceState {
  mac: string;
  name: string;
  model: DeviceModel;
  model_code: string;
  serial: string;
  firmware_left: string;
  firmware_right: string | null;
  firmware_case: string | null;
  battery: BatteryState;
  ambient: AmbientState;
  eq: EqState;
  touch: TouchControls;
  settings: DeviceSettings;
  capabilities: DeviceCapabilities;
}

export interface EqPreset {
  id: number;
  name: string;
  bands_db: number[];
}

export interface CustomEqProfile {
  id: string;
  name: string;
  bands_db: number[];
  created_at: number;
}

export interface AudioTelemetry {
  sink_name: string | null;
  codec: string | null;
  profile: string | null;
  sample_spec: string | null;
  is_default_sink: boolean;
}

export const BAND_LABELS = ["100", "200", "400", "800", "1.6k", "3.2k", "6.4k", "12.8k"] as const;

export const TOUCH_ACTION_LABELS: Record<number, string> = {
  0: "Aumentar volume",
  1: "Diminuir volume",
  2: "Faixa anterior",
  3: "Próxima faixa",
  4: "Som ambiente",
  5: "Assistente de voz",
  6: "Play / Pause",
  7: "Modo jogo",
};

export const LIBERTY_4_NC_TOUCH_ACTIONS = [6, 3, 2, 0, 1, 4, 5, 7] as const;

export const TRANSPORT_SCENES = [
  { id: 0, label: "Avião" },
  { id: 1, label: "Trem" },
  { id: 2, label: "Ônibus" },
  { id: 3, label: "Carro" },
] as const;

export const AUTO_POWER_OFF_LABELS = ["10 min", "20 min", "30 min", "60 min"] as const;

export const CUSTOM_EQ_PRESET_ID = 0xfe00;
