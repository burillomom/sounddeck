use serde::Serialize;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct AudioTelemetry {
    pub sink_name: Option<String>,
    pub codec: Option<String>,
    pub profile: Option<String>,
    pub sample_spec: Option<String>,
    pub is_default_sink: bool,
}

impl Default for AudioTelemetry {
    fn default() -> Self {
        Self {
            sink_name: None,
            codec: None,
            profile: None,
            sample_spec: None,
            is_default_sink: false,
        }
    }
}

/// Query PipeWire/PulseAudio sink metadata (`api.bluez5.codec`, sample spec, default sink).
pub async fn query_audio_telemetry(mac: &str) -> AudioTelemetry {
    let mac_upper = mac.to_ascii_uppercase();
    let mac_underscores = mac_upper.replace(':', "_");
    let expected_prefix = format!("bluez_output.{mac_underscores}");

    let default_sink = Command::new("pactl")
        .args(["get-default-sink"])
        .env("LC_ALL", "C")
        .output()
        .await
        .ok()
        .and_then(|o| {
            if o.status.success() {
                Some(String::from_utf8_lossy(&o.stdout).trim().to_string())
            } else {
                None
            }
        });

    let Ok(out) = Command::new("pactl")
        .args(["list", "sinks"])
        .env("LC_ALL", "C")
        .output()
        .await
    else {
        return AudioTelemetry::default();
    };

    if !out.status.success() {
        return AudioTelemetry::default();
    }

    let text = String::from_utf8_lossy(&out.stdout);
    parse_pactl_sinks(&text, &expected_prefix, &mac_upper, default_sink.as_deref())
}

fn parse_pactl_sinks(
    text: &str,
    expected_prefix: &str,
    mac_upper: &str,
    default_sink: Option<&str>,
) -> AudioTelemetry {
    for block in text.split("Sink #") {
        let mut name: Option<String> = None;
        let mut sample_spec: Option<String> = None;
        let mut codec: Option<String> = None;
        let mut profile: Option<String> = None;
        let mut address: Option<String> = None;

        for line in block.lines() {
            let trimmed = line.trim();
            if let Some(v) = trimmed.strip_prefix("Name:") {
                name = Some(v.trim().to_string());
            } else if let Some(v) = trimmed.strip_prefix("Sample Specification:") {
                sample_spec = Some(v.trim().to_string());
            } else if let Some(v) = trimmed.strip_prefix("api.bluez5.codec =") {
                codec = Some(v.trim().trim_matches('"').to_string());
            } else if let Some(v) = trimmed.strip_prefix("api.bluez5.profile =") {
                profile = Some(v.trim().trim_matches('"').to_string());
            } else if let Some(v) = trimmed.strip_prefix("api.bluez5.address =") {
                address = Some(v.trim().trim_matches('"').to_ascii_uppercase());
            }
        }

        let name_matches = name
            .as_deref()
            .is_some_and(|n| n.starts_with(expected_prefix));
        let addr_matches = address.as_deref() == Some(mac_upper);

        if name_matches || addr_matches {
            let is_default_sink = match (name.as_deref(), default_sink) {
                (Some(n), Some(def)) => n == def,
                _ => false,
            };
            return AudioTelemetry {
                sink_name: name,
                codec,
                profile,
                sample_spec,
                is_default_sink,
            };
        }
    }

    AudioTelemetry::default()
}

/// Set the BlueZ sink for `mac` as the PipeWire default audio output.
pub async fn set_default_sink_for_mac(mac: &str) -> Result<(), String> {
    let telemetry = query_audio_telemetry(mac).await;
    let sink_name = telemetry
        .sink_name
        .ok_or_else(|| "Saída de áudio Bluetooth do fone não encontrada no PipeWire.".to_string())?;

    let out = Command::new("pactl")
        .args(["set-default-sink", &sink_name])
        .env("LC_ALL", "C")
        .output()
        .await
        .map_err(|e| format!("Falha ao executar pactl: {e}"))?;

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("pactl set-default-sink falhou: {}", stderr.trim()));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_pipewire_ldac_sink() {
        let sample = r#"
Sink #55
	Name: alsa_output.pci-0000_01_00.1.hdmi-stereo
	Sample Specification: s32le 2ch 48000Hz

Sink #96
	Name: bluez_output.18_90_67_37_D3_5C.1
	Sample Specification: float32le 2ch 48000Hz
	Properties:
		api.bluez5.profile = "a2dp-sink"
		api.bluez5.codec = "ldac"
		api.bluez5.address = "18:90:67:37:D3:5C"
"#;
        let t = parse_pactl_sinks(
            sample,
            "bluez_output.18_90_67_37_D3_5C",
            "18:90:67:37:D3:5C",
            Some("alsa_output.pci-0000_01_00.1.hdmi-stereo"),
        );
        assert_eq!(t.codec.as_deref(), Some("ldac"));
        assert_eq!(t.profile.as_deref(), Some("a2dp-sink"));
        assert_eq!(t.sample_spec.as_deref(), Some("float32le 2ch 48000Hz"));
        assert!(!t.is_default_sink);
    }
}
