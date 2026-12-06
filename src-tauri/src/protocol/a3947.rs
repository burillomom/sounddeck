use super::{
    build_packet, byte_to_db, db_to_byte, AmbientMode, AmbientState, AncAutomationMode,
    BatteryState, DeviceCapabilities, DeviceModel, DeviceSettings, DeviceState, EqState,
    InboundPacket, TouchControls, TouchSlot, TransparencyMode,
};

#[allow(dead_code)]
pub const CUSTOM_EQ_PRESET_ID: u16 = 0xFE00;

/// Wire gesture IDs from `ClickType` enum in APK (`classes8.dex`).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
#[repr(u8)]
pub enum TouchGestureWire {
    Double = 0,
    LongPress = 1,
    Single = 2,
    Triple = 5,
}

fn parse_ascii(slice: &[u8]) -> String {
    let trimmed: Vec<u8> = slice
        .iter()
        .copied()
        .take_while(|&b| b != 0)
        .filter(|b| b.is_ascii_graphic() || *b == b' ')
        .collect();
    String::from_utf8_lossy(&trimmed).trim().to_string()
}

fn looks_like_case_fw(slice: &[u8]) -> bool {
    slice.len() == 5
        && slice.iter().all(|b| b.is_ascii_digit() || *b == b'.')
        && slice.contains(&b'.')
}

fn parse_touch_slot(sw: u8, act: u8) -> TouchSlot {
    TouchSlot {
        enabled: (sw & 0x0F) == 1,
        action: act & 0x0F,
        single_ear_enabled: (sw >> 4) == 1,
        single_ear_action: act >> 4,
    }
}

fn parse_anc_block(block: &[u8], out: &mut AmbientState) {
    if block.len() < 7 {
        return;
    }
    out.mode = AmbientMode::from_u8(block[0]);
    out.anc_manual_level = (block[1] >> 4).clamp(1, 5);
    out.anc_auto_level = block[1] & 0x0F;
    out.transparency_mode = TransparencyMode::from_u8(block[2]);
    out.anc_automation = AncAutomationMode::from_u8(block[3]);
    out.wind_noise_suppression = (block[4] & 0x01) != 0;
    out.wind_detected = (block[4] & 0x02) != 0;
    out.environment_detection = block[5] == 1;
    out.transport_scene = block[6];
}

pub fn parse_info_packet(mac: &str, name: &str, raw: &[u8]) -> Option<DeviceState> {
    if raw.len() < 164 {
        return None;
    }

    let tws = raw[10] == 1;
    let left_bat = raw[11].min(5);
    let right_bat = raw[12].min(5);
    let left_chg = raw[13] == 1;
    let right_chg = raw[14] == 1;

    let firmware_left = parse_ascii(&raw[15..20]);
    let firmware_right = parse_ascii(&raw[20..25]);
    let serial = parse_ascii(&raw[25..41]);

    let (firmware_case, eq_start) = if raw.len() >= 169 && looks_like_case_fw(&raw[41..46]) {
        (Some(parse_ascii(&raw[41..46])), 46usize)
    } else {
        (None, 41usize)
    };

    if raw.len() < eq_start + 74 {
        return None;
    }

    let preset_id = u16::from_le_bytes([raw[eq_start], raw[eq_start + 1]]);
    let is_custom = raw[eq_start + 1] == 0xFE;
    let mut bands_db = [0.0f32; 8];
    for (idx, band) in bands_db.iter_mut().enumerate() {
        *band = byte_to_db(raw[eq_start + 2 + idx]);
    }

    let custom_len_off = eq_start + 71;
    let custom_len = raw[custom_len_off] as usize;
    let anc_off = custom_len_off + custom_len;

    if raw.len() < anc_off + 8 || custom_len < 17 {
        return None;
    }

    let btn_base = custom_len_off + 1;
    let cycle_mask = raw[anc_off - 1];
    let touch = TouchControls {
        left_single: parse_touch_slot(raw[btn_base], raw[btn_base + 1]),
        right_single: parse_touch_slot(raw[btn_base + 2], raw[btn_base + 3]),
        left_double: parse_touch_slot(raw[btn_base + 4], raw[btn_base + 5]),
        right_double: parse_touch_slot(raw[btn_base + 6], raw[btn_base + 7]),
        left_long: parse_touch_slot(raw[btn_base + 8], raw[btn_base + 9]),
        right_long: parse_touch_slot(raw[btn_base + 10], raw[btn_base + 11]),
        left_triple: parse_touch_slot(raw[btn_base + 12], raw[btn_base + 13]),
        right_triple: parse_touch_slot(raw[btn_base + 14], raw[btn_base + 15]),
        cycle_anc: (cycle_mask & (1 << 0)) != 0,
        cycle_trans: (cycle_mask & (1 << 1)) != 0,
        cycle_normal: (cycle_mask & (1 << 2)) != 0,
        single_cycle_anc: (cycle_mask & (1 << 3)) != 0,
        single_cycle_trans: (cycle_mask & (1 << 4)) != 0,
        single_cycle_normal: (cycle_mask & (1 << 5)) != 0,
    };

    let mut ambient = AmbientState::default();
    parse_anc_block(&raw[anc_off..anc_off + 7], &mut ambient);

    let payload_end = raw.len() - 1;
    let get_b = |delta: usize| -> Option<u8> {
        let idx = anc_off + delta;
        if idx < payload_end {
            Some(raw[idx])
        } else {
            None
        }
    };

    let case_bat = get_b(13).map(|b| b.min(5));
    let settings = DeviceSettings {
        leaky_compensation: get_b(15).is_some_and(|b| b == 1),
        sidetone: get_b(16).is_some_and(|b| b == 1),
        gaming_mode: get_b(17).is_some_and(|b| b == 1),
        touch_tone: get_b(18).is_some_and(|b| b == 1),
        ldac: get_b(20).is_some_and(|b| b == 1),
        dual_connection: get_b(21).is_some_and(|b| b == 1),
        surround_3d: get_b(22).is_some_and(|b| b > 0),
        hearing_protect_enabled: get_b(23).is_some_and(|b| b == 1),
        hearing_protect_db: get_b(24).map(|b| b.clamp(70, 100)).unwrap_or(90),
        wear_detection: get_b(26)
            .or_else(|| get_b(19))
            .is_some_and(|b| b == 1),
        in_ear_beep: get_b(27).is_some_and(|b| b == 1),
        auto_power_off_enabled: get_b(28).is_some_and(|b| b == 1),
        auto_power_off_index: get_b(29).unwrap_or(2).min(3),
        low_battery_alert: get_b(31).is_some_and(|b| b == 1),
    };

    Some(DeviceState {
        mac: mac.to_string(),
        name: name.to_string(),
        model: DeviceModel::Liberty4Nc,
        model_code: DeviceModel::Liberty4Nc.code().to_string(),
        serial,
        firmware_left,
        firmware_right: Some(firmware_right),
        firmware_case,
        battery: BatteryState {
            is_tws: tws,
            left_level: left_bat,
            right_level: right_bat,
            case_level: case_bat,
            left_charging: left_chg,
            right_charging: right_chg,
            single_level: left_bat.max(right_bat),
            single_charging: left_chg || right_chg,
        },
        ambient,
        eq: EqState {
            preset_id,
            is_custom,
            bands_db,
        },
        touch,
        settings,
        capabilities: DeviceCapabilities {
            has_tws_battery: true,
            has_adaptive_anc: true,
            has_wind_suppression: true,
            has_transparency_modes: true,
            has_touch_controls: true,
            has_ldac: true,
            has_dual_connection: true,
            has_gaming_mode: true,
            has_wear_detection: true,
            has_surround_3d: true,
            has_leaky_compensation: true,
            has_sidetone: true,
            has_hearing_protect: true,
            has_auto_power_off: true,
            has_prompt_tones: true,
        },
    })
}

pub fn apply_packet(state: &mut DeviceState, pkt: &InboundPacket) -> bool {
    let raw = &pkt.raw;
    match (pkt.group, pkt.cmd) {
        (0x01, 0x01) => {
            if let Some(updated) = parse_info_packet(&state.mac, &state.name, raw) {
                *state = updated;
                return true;
            }
            false
        }
        (0x01, 0x03) if raw.len() >= 12 => {
            state.battery.left_level = raw[9].min(5);
            state.battery.right_level = raw[10].min(5);
            if raw.len() >= 15 {
                // Byte 13 carries case battery in some pushes when >= 15 bytes
                let candidate = raw[raw.len() - 2];
                if candidate <= 5 {
                    state.battery.case_level = Some(candidate);
                }
            }
            true
        }
        (0x01, 0x04) if raw.len() >= 12 => {
            state.battery.left_charging = raw[9] == 1;
            state.battery.right_charging = raw[10] == 1;
            state.battery.single_charging = state.battery.left_charging || state.battery.right_charging;
            true
        }
        (0x01, 0x05) if raw.len() >= 11 => {
            state.battery.is_tws = raw[10] == 1;
            true
        }
        (0x06, 0x01) if raw.len() >= 17 => {
            parse_anc_block(&raw[9..16], &mut state.ambient);
            true
        }
        _ => false,
    }
}

// --- Outbound Command Builders ---

pub fn cmd_get_info() -> Vec<u8> {
    build_packet(0x01, 0x01, &[])
}

pub fn cmd_set_anc(ambient: &AmbientState) -> Vec<u8> {
    let level_byte =
        ((ambient.anc_manual_level.clamp(1, 5)) << 4) | (ambient.anc_auto_level & 0x0F);
    let payload = [
        ambient.mode as u8,
        level_byte,
        ambient.transparency_mode as u8,
        ambient.anc_automation as u8,
        ambient.wind_noise_suppression as u8,
        ambient.environment_detection as u8,
        ambient.transport_scene,
    ];
    build_packet(0x06, 0x81, &payload)
}

pub fn cmd_set_anc_cycle(mask: u8) -> Vec<u8> {
    build_packet(0x06, 0x82, &[mask])
}

pub fn cmd_set_eq(preset_id: u16, bands_db: &[f32; 8]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(22);
    payload.extend_from_slice(&preset_id.to_le_bytes());
    let encoded: [u8; 8] = std::array::from_fn(|i| db_to_byte(bands_db[i]));
    payload.extend_from_slice(&encoded);
    payload.push(120); // 9th DRC neutral byte
    payload.push(0);
    payload.extend_from_slice(&encoded);
    payload.push(120);
    payload.push(0);
    build_packet(0x02, 0x81, &payload)
}

pub fn cmd_set_touch_action(
    is_right: bool,
    gesture: TouchGestureWire,
    tws_action: u8,
    single_action: u8,
) -> Vec<u8> {
    let packed = ((single_action & 0x0F) << 4) | (tws_action & 0x0F);
    build_packet(0x04, 0x81, &[is_right as u8, gesture as u8, packed])
}

pub fn cmd_set_touch_enable(
    is_right: bool,
    gesture: TouchGestureWire,
    tws_enabled: bool,
    single_enabled: bool,
) -> Vec<u8> {
    let packed = ((single_enabled as u8) << 4) | (tws_enabled as u8);
    build_packet(0x04, 0x83, &[is_right as u8, gesture as u8, packed])
}

pub fn cmd_set_wear_detection(on: bool) -> Vec<u8> {
    build_packet(0x01, 0x81, &[on as u8])
}

pub fn cmd_set_touch_tone(on: bool) -> Vec<u8> {
    build_packet(0x01, 0x83, &[on as u8])
}

pub fn cmd_set_sidetone(on: bool) -> Vec<u8> {
    build_packet(0x01, 0x84, &[on as u8])
}

pub fn cmd_set_auto_power_off(on: bool, index: u8) -> Vec<u8> {
    build_packet(0x01, 0x86, &[on as u8, index.min(3)])
}

pub fn cmd_set_in_ear_beep(on: bool) -> Vec<u8> {
    build_packet(0x01, 0x8C, &[on as u8])
}

pub fn cmd_set_ldac(on: bool) -> Vec<u8> {
    build_packet(0x01, 0xFF, &[on as u8])
}

pub fn cmd_set_surround_3d(on: bool) -> Vec<u8> {
    build_packet(0x02, 0x86, &[on as u8])
}

pub fn cmd_set_hearing_protect(on: bool, db_limit: u8) -> Vec<u8> {
    build_packet(0x0A, 0x81, &[on as u8, db_limit.clamp(70, 100)])
}

pub fn cmd_set_dual_connection(on: bool) -> Vec<u8> {
    build_packet(0x0B, 0x84, &[on as u8])
}

pub fn cmd_set_low_battery_alert(on: bool) -> Vec<u8> {
    build_packet(0x10, 0x82, &[on as u8])
}

pub fn cmd_set_gaming_mode(on: bool) -> Vec<u8> {
    build_packet(0x10, 0x85, &[on as u8])
}

pub fn cmd_set_leaky_compensation(on: bool) -> Vec<u8> {
    build_packet(0x10, 0x86, &[on as u8])
}

#[cfg(test)]
pub mod tests {
    use super::*;
    use crate::protocol::verify_checksum;

    /// Exact 169-byte capture from live `soundcore Liberty 4 NC` (FW 08.61, Case 0.1.6).
    pub const REAL_CAPTURE_BYTES: [u8; 169] = [
        0x09, 0xff, 0x00, 0x00, 0x01, 0x01, 0x01, 0xa9, 0x00, 0x01, 0x01, 0x05, 0x05, 0x00, 0x00,
        0x30, 0x38, 0x2e, 0x36, 0x31, 0x30, 0x38, 0x2e, 0x36, 0x31, 0x33, 0x39, 0x34, 0x37, 0x31,
        0x38, 0x39, 0x30, 0x36, 0x37, 0x33, 0x37, 0x64, 0x33, 0x35, 0x63, 0x30, 0x2e, 0x31, 0x2e,
        0x36, 0x00, 0x00, 0x78, 0x78, 0x78, 0x78, 0x78, 0x78, 0x78, 0x78, 0x78, 0x00, 0xff, 0xff,
        0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff,
        0xff, 0xff, 0xff, 0xff, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00,
        0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00,
        0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00, 0x12, 0x11, 0x66,
        0x11, 0x66, 0x11, 0x32, 0x11, 0x33, 0x11, 0x41, 0x11, 0x40, 0x00, 0x14, 0x00, 0x14, 0x33,
        0x01, 0x50, 0x00, 0x01, 0x00, 0x01, 0x03, 0x00, 0x00, 0x00, 0x00, 0xff, 0xff, 0x04, 0x64,
        0x00, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x5a, 0x00, 0x01, 0x01, 0x01, 0x02,
        0x01, 0x01, 0xff, 0x08,
    ];

    #[test]
    fn parse_real_liberty_4_nc_capture() {
        assert!(verify_checksum(&REAL_CAPTURE_BYTES));
        let st = parse_info_packet(
            "18:90:67:37:D3:5C",
            "soundcore Liberty 4 NC",
            &REAL_CAPTURE_BYTES,
        )
        .expect("should parse real A3947 state packet");

        assert_eq!(st.firmware_left, "08.61");
        assert_eq!(st.firmware_right.as_deref(), Some("08.61"));
        assert_eq!(st.firmware_case.as_deref(), Some("0.1.6"));
        assert_eq!(st.serial, "394718906737d35c");

        assert!(st.battery.is_tws);
        assert_eq!(st.battery.left_level, 5);
        assert_eq!(st.battery.right_level, 5);
        assert_eq!(st.battery.case_level, Some(4));
        assert!(!st.battery.left_charging);
        assert!(!st.battery.right_charging);

        assert_eq!(st.eq.preset_id, 0);
        assert!(!st.eq.is_custom);
        assert_eq!(st.eq.bands_db, [0.0; 8]);

        assert_eq!(st.ambient.mode, AmbientMode::Transparency);
        assert_eq!(st.ambient.anc_manual_level, 5);
        assert_eq!(st.ambient.anc_automation, AncAutomationMode::Adaptive);
        assert_eq!(st.ambient.transparency_mode, TransparencyMode::FullyTransparent);
        assert!(st.ambient.environment_detection);
        assert_eq!(st.ambient.transport_scene, 3);
        assert!(!st.ambient.wind_noise_suppression);

        assert!(st.touch.left_single.enabled);
        assert_eq!(st.touch.left_single.action, 6);
        assert_eq!(st.touch.left_double.action, 2);
        assert_eq!(st.touch.right_double.action, 3);
        assert_eq!(st.touch.left_long.action, 1);
        assert_eq!(st.touch.left_long.single_ear_action, 4);
        assert_eq!(st.touch.right_long.action, 0);
        assert!(!st.touch.left_triple.enabled);
        assert!(st.touch.cycle_anc);
        assert!(st.touch.cycle_trans);
        assert!(!st.touch.cycle_normal);

        assert!(st.settings.ldac);
        assert!(!st.settings.dual_connection);
        assert!(st.settings.wear_detection);
        assert!(st.settings.touch_tone);
        assert!(st.settings.in_ear_beep);
        assert!(st.settings.auto_power_off_enabled);
        assert_eq!(st.settings.auto_power_off_index, 2);
        assert_eq!(st.settings.hearing_protect_db, 90);
        assert!(!st.settings.hearing_protect_enabled);
        assert!(st.settings.low_battery_alert);
    }

    #[test]
    fn outbound_commands_verify_format() {
        let eq = cmd_set_eq(CUSTOM_EQ_PRESET_ID, &[2.0, 1.0, 0.0, -1.0, 0.5, 2.0, 3.0, 4.0]);
        assert_eq!(&eq[0..7], &[0x08, 0xEE, 0x00, 0x00, 0x00, 0x02, 0x81]);
        assert_eq!(eq.len(), 32);
        assert!(verify_checksum(&eq));

        let ldac = cmd_set_ldac(true);
        assert_eq!(ldac, vec![0x08, 0xEE, 0x00, 0x00, 0x00, 0x01, 0xFF, 0x0B, 0x00, 0x01, 0x02]);
    }
}
