use super::{
    build_packet, byte_to_db, db_to_byte, AmbientMode, AmbientState, BatteryState,
    DeviceCapabilities, DeviceModel, DeviceSettings, DeviceState, EqState, InboundPacket,
    Q30AncScene, TouchControls,
};

fn parse_ascii(slice: &[u8]) -> String {
    let trimmed: Vec<u8> = slice
        .iter()
        .copied()
        .take_while(|&b| b != 0)
        .filter(|b| b.is_ascii_graphic() || *b == b' ')
        .collect();
    String::from_utf8_lossy(&trimmed).trim().to_string()
}

pub fn parse_info_packet(
    mac: &str,
    name: &str,
    model: DeviceModel,
    raw: &[u8],
) -> Option<DeviceState> {
    // Q30 `01 01` state frame is 70 bytes (`0x46`) on standard A3028, or >= 77 bytes on A3028CC.
    if raw.len() < 70 {
        return None;
    }

    let battery_level = raw[9].min(5);
    let charging = raw[10] == 1;

    let preset_id = u16::from_le_bytes([raw[11], raw[12]]);
    let is_custom = raw[12] == 0xFE;
    let mut bands_db = [0.0f32; 8];
    for (idx, band) in bands_db.iter_mut().enumerate() {
        *band = byte_to_db(raw[13 + idx]);
    }

    let ambient = AmbientState {
        mode: AmbientMode::from_u8(raw[44]),
        q30_scene: Q30AncScene::from_u8(raw[45]),
        q30_custom_anc: raw[47],
        ..AmbientState::default()
    };

    let firmware = parse_ascii(&raw[48..53]);
    let serial = parse_ascii(&raw[53..69]);

    let is_cc = model == DeviceModel::LifeQ30Cc || raw.len() >= 77;
    let settings = if is_cc && raw.len() >= 77 {
        DeviceSettings {
            touch_tone: raw[69] == 1,
            dual_connection: raw[71] == 1,
            auto_power_off_enabled: raw[72] == 1,
            auto_power_off_index: raw[73].min(3),
            ..DeviceSettings::default()
        }
    } else {
        DeviceSettings::default()
    };

    Some(DeviceState {
        mac: mac.to_string(),
        name: name.to_string(),
        model,
        model_code: model.code().to_string(),
        serial,
        firmware_left: firmware,
        firmware_right: None,
        firmware_case: None,
        battery: BatteryState {
            is_tws: false,
            left_level: battery_level,
            right_level: battery_level,
            case_level: None,
            left_charging: charging,
            right_charging: charging,
            single_level: battery_level,
            single_charging: charging,
        },
        ambient,
        eq: EqState {
            preset_id,
            is_custom,
            bands_db,
        },
        touch: TouchControls::default(),
        settings,
        capabilities: DeviceCapabilities {
            has_tws_battery: false,
            has_adaptive_anc: false,
            has_wind_suppression: false,
            has_transparency_modes: false,
            has_touch_controls: false,
            has_ldac: false,
            has_dual_connection: is_cc,
            has_gaming_mode: false,
            has_wear_detection: false,
            has_surround_3d: false,
            has_leaky_compensation: false,
            has_sidetone: false,
            has_hearing_protect: false,
            has_auto_power_off: is_cc,
            has_prompt_tones: is_cc,
        },
    })
}

pub fn apply_packet(state: &mut DeviceState, pkt: &InboundPacket) -> bool {
    let raw = &pkt.raw;
    match (pkt.group, pkt.cmd) {
        (0x01, 0x01) => {
            if let Some(updated) = parse_info_packet(&state.mac, &state.name, state.model, raw) {
                *state = updated;
                return true;
            }
            false
        }
        (0x01, 0x03) if raw.len() >= 11 => {
            let lvl = raw[9].min(5);
            state.battery.single_level = lvl;
            state.battery.left_level = lvl;
            state.battery.right_level = lvl;
            true
        }
        (0x01, 0x04) if raw.len() >= 11 => {
            let chg = raw[9] == 1;
            state.battery.single_charging = chg;
            state.battery.left_charging = chg;
            state.battery.right_charging = chg;
            true
        }
        (0x06, 0x01) if raw.len() >= 14 => {
            state.ambient.mode = AmbientMode::from_u8(raw[9]);
            state.ambient.q30_scene = Q30AncScene::from_u8(raw[10]);
            state.ambient.q30_custom_anc = raw[12];
            true
        }
        _ => false,
    }
}

pub fn cmd_get_info() -> Vec<u8> {
    build_packet(0x01, 0x01, &[])
}

pub fn cmd_set_anc(ambient: &AmbientState) -> Vec<u8> {
    build_packet(
        0x06,
        0x81,
        &[
            ambient.mode as u8,
            ambient.q30_scene as u8,
            0x01, // transparency mode fixed on Q30
            ambient.q30_custom_anc,
        ],
    )
}

pub fn cmd_set_eq(preset_id: u16, bands_db: &[f32; 8]) -> Vec<u8> {
    let mut payload = Vec::with_capacity(10);
    payload.extend_from_slice(&preset_id.to_le_bytes());
    for i in 0..8 {
        payload.push(db_to_byte(bands_db[i]));
    }
    build_packet(0x02, 0x81, &payload)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::protocol::verify_checksum;

    #[test]
    fn parse_q30_state_fixture() {
        let mut raw = vec![0u8; 70];
        raw[..9].copy_from_slice(&[0x09, 0xFF, 0x00, 0x00, 0x00, 0x01, 0x01, 0x46, 0x00]);
        raw[9] = 4; // 80%
        raw[10] = 1; // charging
        raw[11] = 0x00;
        raw[12] = 0xFE; // custom EQ
        raw[13..21].copy_from_slice(&[140, 130, 120, 110, 120, 135, 145, 150]);
        raw[44] = 0; // ANC
        raw[45] = 2; // Indoor
        raw[46] = 1;
        raw[47] = 0;
        raw[48..53].copy_from_slice(b"02.30");
        raw[53..69].copy_from_slice(b"3028AC122FACE55C");
        let sum = raw[..69].iter().fold(0u8, |a, &b| a.wrapping_add(b));
        raw[69] = sum;

        assert!(verify_checksum(&raw));
        let st = parse_info_packet("AC:12:2F:AC:E5:5C", "Soundcore Life Q30", DeviceModel::LifeQ30, &raw)
            .expect("should parse Q30 state");

        assert_eq!(st.battery.single_level, 4);
        assert!(st.battery.single_charging);
        assert!(st.eq.is_custom);
        assert_eq!(st.eq.bands_db, [2.0, 1.0, 0.0, -1.0, 0.0, 1.5, 2.5, 3.0]);
        assert_eq!(st.ambient.mode, AmbientMode::Anc);
        assert_eq!(st.ambient.q30_scene, Q30AncScene::Indoor);
        assert_eq!(st.firmware_left, "02.30");
        assert_eq!(st.serial, "3028AC122FACE55C");
    }

    #[test]
    fn outbound_q30_commands() {
        let eq = cmd_set_eq(0, &[0.0; 8]);
        assert_eq!(eq.len(), 20);
        assert!(verify_checksum(&eq));

        let anc = cmd_set_anc(&AmbientState {
            mode: AmbientMode::Anc,
            q30_scene: Q30AncScene::Outdoor,
            ..AmbientState::default()
        });
        assert_eq!(&anc[5..13], &[0x06, 0x81, 0x0E, 0x00, 0x00, 0x01, 0x01, 0x00]);
        assert!(verify_checksum(&anc));
    }
}
