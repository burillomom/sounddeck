pub mod a3028;
pub mod a3947;
pub mod presets;

use serde::{Deserialize, Serialize};

pub const OUTBOUND_PREFIX: [u8; 5] = [0x08, 0xEE, 0x00, 0x00, 0x00];
pub const INBOUND_MAGIC: [u8; 4] = [0x09, 0xFF, 0x00, 0x00];

pub const UUID_LIBERTY_4_NC: &str = "0cf12d31-fac3-4553-bd80-d6832e7b3947";
pub const UUID_LIFE_Q30: &str = "00001101-0000-1000-8000-00805f9b34fb";
pub const UUID_LIFE_Q30_CC: &str = "0cf12d31-fac3-4553-bd80-d6832e7b302a";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum DeviceModel {
    Liberty4Nc,
    LifeQ30,
    LifeQ30Cc,
}

impl DeviceModel {
    pub fn display_name(&self) -> &'static str {
        match self {
            DeviceModel::Liberty4Nc => "soundcore Liberty 4 NC",
            DeviceModel::LifeQ30 => "Soundcore Life Q30",
            DeviceModel::LifeQ30Cc => "Soundcore Life Q30 (CC)",
        }
    }

    pub fn code(&self) -> &'static str {
        match self {
            DeviceModel::Liberty4Nc => "A3947",
            DeviceModel::LifeQ30 => "A3028",
            DeviceModel::LifeQ30Cc => "A3028CC",
        }
    }

    pub fn spp_uuid(&self) -> &'static str {
        match self {
            DeviceModel::Liberty4Nc => UUID_LIBERTY_4_NC,
            DeviceModel::LifeQ30 => UUID_LIFE_Q30,
            DeviceModel::LifeQ30Cc => UUID_LIFE_Q30_CC,
        }
    }

    /// Infer model from BlueZ advertised UUIDs and device name.
    pub fn detect(name: &str, uuids: &[String]) -> Option<Self> {
        let lower_uuids: Vec<String> = uuids.iter().map(|u| u.to_ascii_lowercase()).collect();
        if lower_uuids.iter().any(|u| u == UUID_LIBERTY_4_NC) {
            return Some(DeviceModel::Liberty4Nc);
        }
        if lower_uuids.iter().any(|u| u == UUID_LIFE_Q30_CC) {
            return Some(DeviceModel::LifeQ30Cc);
        }
        let lower_name = name.to_ascii_lowercase();
        if lower_name.contains("liberty 4 nc") || lower_name.contains("a3947") {
            return Some(DeviceModel::Liberty4Nc);
        }
        if lower_name.contains("life q30") || lower_name.contains("q30") || lower_name.contains("a3028") {
            return Some(DeviceModel::LifeQ30);
        }
        None
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PairedDevice {
    pub mac: String,
    pub name: String,
    pub model: DeviceModel,
    pub model_code: String,
    pub spp_uuid: String,
    pub bt_connected: bool,
    pub rfcomm_connected: bool,
    pub bt_battery_pct: Option<u8>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AmbientMode {
    Anc = 0,
    Transparency = 1,
    Normal = 2,
}

impl AmbientMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            0 => AmbientMode::Anc,
            1 => AmbientMode::Transparency,
            _ => AmbientMode::Normal,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum AncAutomationMode {
    Manual = 0,
    Adaptive = 1,
    Transportation = 2,
}

impl AncAutomationMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => AncAutomationMode::Adaptive,
            2 => AncAutomationMode::Transportation,
            _ => AncAutomationMode::Manual,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TransparencyMode {
    FullyTransparent = 0,
    VocalMode = 1,
}

impl TransparencyMode {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => TransparencyMode::VocalMode,
            _ => TransparencyMode::FullyTransparent,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Q30AncScene {
    Transport = 0,
    Outdoor = 1,
    Indoor = 2,
}

impl Q30AncScene {
    pub fn from_u8(v: u8) -> Self {
        match v {
            1 => Q30AncScene::Outdoor,
            2 => Q30AncScene::Indoor,
            _ => Q30AncScene::Transport,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TouchSlot {
    pub enabled: bool,
    pub action: u8,
    pub single_ear_enabled: bool,
    pub single_ear_action: u8,
}

impl Default for TouchSlot {
    fn default() -> Self {
        Self {
            enabled: false,
            action: 6,
            single_ear_enabled: false,
            single_ear_action: 6,
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct TouchControls {
    pub left_single: TouchSlot,
    pub right_single: TouchSlot,
    pub left_double: TouchSlot,
    pub right_double: TouchSlot,
    pub left_long: TouchSlot,
    pub right_long: TouchSlot,
    pub left_triple: TouchSlot,
    pub right_triple: TouchSlot,
    pub cycle_anc: bool,
    pub cycle_trans: bool,
    pub cycle_normal: bool,
    pub single_cycle_anc: bool,
    pub single_cycle_trans: bool,
    pub single_cycle_normal: bool,
}

impl TouchControls {
    pub fn cycle_mask(&self) -> u8 {
        let mut mask = 0u8;
        if self.cycle_anc { mask |= 1 << 0; }
        if self.cycle_trans { mask |= 1 << 1; }
        if self.cycle_normal { mask |= 1 << 2; }
        if self.single_cycle_anc { mask |= 1 << 3; }
        if self.single_cycle_trans { mask |= 1 << 4; }
        if self.single_cycle_normal { mask |= 1 << 5; }
        mask
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EqState {
    pub preset_id: u16,
    pub is_custom: bool,
    pub bands_db: [f32; 8],
}

impl Default for EqState {
    fn default() -> Self {
        Self {
            preset_id: 0,
            is_custom: false,
            bands_db: [0.0; 8],
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AmbientState {
    pub mode: AmbientMode,
    pub anc_automation: AncAutomationMode,
    pub anc_manual_level: u8,
    pub anc_auto_level: u8,
    pub transparency_mode: TransparencyMode,
    pub wind_noise_suppression: bool,
    pub wind_detected: bool,
    pub environment_detection: bool,
    pub transport_scene: u8,
    pub q30_scene: Q30AncScene,
    pub q30_custom_anc: u8,
}

impl Default for AmbientState {
    fn default() -> Self {
        Self {
            mode: AmbientMode::Normal,
            anc_automation: AncAutomationMode::Adaptive,
            anc_manual_level: 5,
            anc_auto_level: 0,
            transparency_mode: TransparencyMode::FullyTransparent,
            wind_noise_suppression: false,
            wind_detected: false,
            environment_detection: true,
            transport_scene: 0,
            q30_scene: Q30AncScene::Transport,
            q30_custom_anc: 0,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BatteryState {
    pub is_tws: bool,
    /// Scale 0..=5 (0=0%, 5=100%)
    pub left_level: u8,
    pub right_level: u8,
    pub case_level: Option<u8>,
    pub left_charging: bool,
    pub right_charging: bool,
    /// Single headband battery 0..=5 for Life Q30
    pub single_level: u8,
    pub single_charging: bool,
}

impl Default for BatteryState {
    fn default() -> Self {
        Self {
            is_tws: false,
            left_level: 0,
            right_level: 0,
            case_level: None,
            left_charging: false,
            right_charging: false,
            single_level: 0,
            single_charging: false,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceCapabilities {
    pub has_tws_battery: bool,
    pub has_adaptive_anc: bool,
    pub has_wind_suppression: bool,
    pub has_transparency_modes: bool,
    pub has_touch_controls: bool,
    pub has_ldac: bool,
    pub has_dual_connection: bool,
    pub has_gaming_mode: bool,
    pub has_wear_detection: bool,
    pub has_surround_3d: bool,
    pub has_leaky_compensation: bool,
    pub has_sidetone: bool,
    pub has_hearing_protect: bool,
    pub has_auto_power_off: bool,
    pub has_prompt_tones: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceSettings {
    pub ldac: bool,
    pub dual_connection: bool,
    pub gaming_mode: bool,
    pub wear_detection: bool,
    pub surround_3d: bool,
    pub leaky_compensation: bool,
    pub sidetone: bool,
    pub hearing_protect_enabled: bool,
    pub hearing_protect_db: u8,
    pub auto_power_off_enabled: bool,
    pub auto_power_off_index: u8,
    pub touch_tone: bool,
    pub in_ear_beep: bool,
    pub low_battery_alert: bool,
}

impl Default for DeviceSettings {
    fn default() -> Self {
        Self {
            ldac: false,
            dual_connection: false,
            gaming_mode: false,
            wear_detection: false,
            surround_3d: false,
            leaky_compensation: false,
            sidetone: false,
            hearing_protect_enabled: false,
            hearing_protect_db: 90,
            auto_power_off_enabled: false,
            auto_power_off_index: 2,
            touch_tone: true,
            in_ear_beep: true,
            low_battery_alert: true,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DeviceState {
    pub mac: String,
    pub name: String,
    pub model: DeviceModel,
    pub model_code: String,
    pub serial: String,
    pub firmware_left: String,
    pub firmware_right: Option<String>,
    pub firmware_case: Option<String>,
    pub battery: BatteryState,
    pub ambient: AmbientState,
    pub eq: EqState,
    pub touch: TouchControls,
    pub settings: DeviceSettings,
    pub capabilities: DeviceCapabilities,
}

/// Build an outbound Soundcore packet with framing and 8-bit wrapping checksum.
pub fn build_packet(group: u8, cmd: u8, payload: &[u8]) -> Vec<u8> {
    let total_len = (10 + payload.len()) as u16;
    let mut pkt = Vec::with_capacity(total_len as usize);
    pkt.extend_from_slice(&OUTBOUND_PREFIX);
    pkt.push(group);
    pkt.push(cmd);
    pkt.extend_from_slice(&total_len.to_le_bytes());
    pkt.extend_from_slice(payload);
    let checksum = pkt.iter().fold(0u8, |acc, &b| acc.wrapping_add(b));
    pkt.push(checksum);
    pkt
}

pub fn verify_checksum(pkt: &[u8]) -> bool {
    if pkt.len() < 10 {
        return false;
    }
    let sum = pkt[..pkt.len() - 1]
        .iter()
        .fold(0u8, |acc, &b| acc.wrapping_add(b));
    sum == pkt[pkt.len() - 1]
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InboundPacket {
    pub direction: u8,
    pub group: u8,
    pub cmd: u8,
    pub raw: Vec<u8>,
}

/// Stateful streaming extractor for Soundcore RFCOMM frames (`09 FF 00 00 ...`).
#[derive(Debug, Default)]
pub struct FrameExtractor {
    buf: Vec<u8>,
}

impl FrameExtractor {
    pub fn push(&mut self, data: &[u8]) -> Vec<InboundPacket> {
        self.buf.extend_from_slice(data);
        let mut packets = Vec::new();

        loop {
            let Some(pos) = self
                .buf
                .windows(INBOUND_MAGIC.len())
                .position(|w| w == INBOUND_MAGIC)
            else {
                // Keep trailing bytes that could be a partial magic prefix.
                let keep = self.buf.len().min(3);
                let drain_to = self.buf.len() - keep;
                if drain_to > 0 {
                    self.buf.drain(..drain_to);
                }
                break;
            };

            if pos > 0 {
                self.buf.drain(..pos);
            }

            if self.buf.len() < 9 {
                break;
            }

            let frame_len = u16::from_le_bytes([self.buf[7], self.buf[8]]) as usize;
            if !(10..=1024).contains(&frame_len) {
                // Corrupt length header; advance past magic and resync.
                self.buf.drain(..1);
                continue;
            }

            if self.buf.len() < frame_len {
                break;
            }

            let frame: Vec<u8> = self.buf.drain(..frame_len).collect();
            if verify_checksum(&frame) {
                packets.push(InboundPacket {
                    direction: frame[4],
                    group: frame[5],
                    cmd: frame[6],
                    raw: frame,
                });
            }
        }

        packets
    }
}

pub fn byte_to_db(b: u8) -> f32 {
    let clamped = b.clamp(60, 180) as i16;
    ((clamped - 120) as f32) / 10.0
}

pub fn db_to_byte(db: f32) -> u8 {
    let scaled = (db.clamp(-6.0, 6.0) * 10.0).round() as i16 + 120;
    scaled.clamp(60, 180) as u8
}

/// Apply an inbound push/ack packet onto an existing `DeviceState`.
pub fn apply_inbound_packet(state: &mut DeviceState, pkt: &InboundPacket) -> bool {
    match state.model {
        DeviceModel::Liberty4Nc => a3947::apply_packet(state, pkt),
        DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => a3028::apply_packet(state, pkt),
    }
}

pub fn parse_initial_state(
    mac: &str,
    name: &str,
    model: DeviceModel,
    pkt: &InboundPacket,
) -> Option<DeviceState> {
    if pkt.group != 0x01 || pkt.cmd != 0x01 {
        return None;
    }
    match model {
        DeviceModel::Liberty4Nc => a3947::parse_info_packet(mac, name, &pkt.raw),
        DeviceModel::LifeQ30 | DeviceModel::LifeQ30Cc => {
            a3028::parse_info_packet(mac, name, model, &pkt.raw)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checksum_and_framing_roundtrip() {
        let pkt = build_packet(0x01, 0x01, &[]);
        assert_eq!(pkt, vec![0x08, 0xEE, 0x00, 0x00, 0x00, 0x01, 0x01, 0x0A, 0x00, 0x02]);
        assert!(verify_checksum(&pkt));
    }

    #[test]
    fn db_byte_conversion_precision() {
        assert_eq!(db_to_byte(0.0), 120);
        assert_eq!(db_to_byte(6.0), 180);
        assert_eq!(db_to_byte(-6.0), 60);
        assert_eq!(db_to_byte(2.5), 145);
        assert_eq!(byte_to_db(120), 0.0);
        assert_eq!(byte_to_db(180), 6.0);
        assert_eq!(byte_to_db(60), -6.0);
        assert_eq!(byte_to_db(145), 2.5);
    }

    #[test]
    fn frame_extractor_handles_split_chunks_and_garbage() {
        let raw = a3947::tests::REAL_CAPTURE_BYTES;
        let mut extractor = FrameExtractor::default();
        let mut combined = vec![0xAA, 0xBB, 0x09, 0xFF]; // noise before valid header
        combined.extend_from_slice(&raw[..40]);
        assert!(extractor.push(&combined).is_empty());

        let rest = extractor.push(&raw[40..]);
        assert_eq!(rest.len(), 1);
        assert_eq!(rest[0].group, 0x01);
        assert_eq!(rest[0].cmd, 0x01);
        assert_eq!(rest[0].raw, raw);
    }
}
