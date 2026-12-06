use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::process::Stdio;
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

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

#[derive(Debug, Clone, Serialize)]
pub struct AudioSink {
    pub name: String,
    pub description: String,
    pub is_default: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
pub struct WiredFilter {
    pub filter_type: String, // "PK" | "LSC" | "HSC"
    pub fc: f32,
    pub gain: f32,
    pub q: f32,
}

#[derive(Debug, Clone, Serialize)]
pub struct WiredEqStatus {
    pub active: bool,
    pub target_sink: Option<String>,
    pub preamp_db: f32,
    pub filter_count: usize,
}

impl Default for WiredEqStatus {
    fn default() -> Self {
        Self {
            active: false,
            target_sink: None,
            preamp_db: 0.0,
            filter_count: 0,
        }
    }
}

pub async fn list_wired_sinks() -> Result<Vec<AudioSink>, String> {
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

    let out = Command::new("pactl")
        .args(["list", "sinks"])
        .env("LC_ALL", "C")
        .output()
        .await
        .map_err(|e| format!("Falha ao executar pactl: {e}"))?;

    if !out.status.success() {
        return Err("pactl list sinks falhou".to_string());
    }

    let text = String::from_utf8_lossy(&out.stdout);
    let mut sinks = Vec::new();

    for block in text.split("Sink #") {
        let mut name: Option<String> = None;
        let mut description: Option<String> = None;
        for line in block.lines() {
            let trimmed = line.trim();
            if let Some(v) = trimmed.strip_prefix("Name:") {
                name = Some(v.trim().to_string());
            } else if let Some(v) = trimmed.strip_prefix("Description:") {
                description = Some(v.trim().to_string());
            }
        }
        if let Some(n) = name {
            if n == "sounddeck_eq" || n.starts_with("bluez_output.") {
                continue;
            }
            let is_default = default_sink.as_deref() == Some(n.as_str());
            sinks.push(AudioSink {
                description: description.unwrap_or_else(|| n.clone()),
                name: n,
                is_default,
            });
        }
    }

    Ok(sinks)
}

#[derive(Default)]
struct PipewireEqInner {
    child: Option<Child>,
    node_id: Option<u32>,
    target_sink: Option<String>,
    previous_default_sink: Option<String>,
    preamp_db: f32,
    filters: Vec<WiredFilter>,
}

pub struct PipewireEqManager {
    inner: Mutex<PipewireEqInner>,
}

impl PipewireEqManager {
    pub fn new() -> Self {
        Self {
            inner: Mutex::new(PipewireEqInner::default()),
        }
    }

    pub async fn status(&self) -> WiredEqStatus {
        let mut guard = self.inner.lock().await;
        if let Some(child) = guard.child.as_mut() {
            if let Ok(Some(_)) = child.try_wait() {
                guard.child = None;
                guard.node_id = None;
            }
        }
        WiredEqStatus {
            active: guard.child.is_some(),
            target_sink: guard.target_sink.clone(),
            preamp_db: guard.preamp_db,
            filter_count: guard.filters.len(),
        }
    }

    pub async fn apply(
        &self,
        target_sink: String,
        preamp_db: f32,
        filters: Vec<WiredFilter>,
    ) -> Result<WiredEqStatus, String> {
        let mut guard = self.inner.lock().await;
        if let Some(child) = guard.child.as_mut() {
            if let Ok(Some(_)) = child.try_wait() {
                guard.child = None;
                guard.node_id = None;
            }
        }

        // Check if we can hot-update parameters live via pw-cli without restarting the stream
        let same_topology = guard.child.is_some()
            && guard.target_sink.as_deref() == Some(target_sink.as_str())
            && guard.filters.len() == filters.len()
            && guard
                .filters
                .iter()
                .zip(filters.iter())
                .all(|(a, b)| a.filter_type == b.filter_type);

        if same_topology {
            if let Some(nid) = guard.node_id {
                if live_update_params(nid, &filters).await.is_ok() {
                    let _ = apply_preamp_volume(preamp_db).await;
                    guard.preamp_db = preamp_db;
                    guard.filters = filters;
                    return Ok(WiredEqStatus {
                        active: true,
                        target_sink: guard.target_sink.clone(),
                        preamp_db: guard.preamp_db,
                        filter_count: guard.filters.len(),
                    });
                }
            }
        }

        // Remember current physical default sink before switching to sounddeck_eq
        if guard.previous_default_sink.is_none() {
            if let Ok(out) = Command::new("pactl")
                .args(["get-default-sink"])
                .env("LC_ALL", "C")
                .output()
                .await
            {
                let cur = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if !cur.is_empty() && cur != "sounddeck_eq" {
                    guard.previous_default_sink = Some(cur);
                }
            }
        }

        // Stop old child if running
        if let Some(mut old) = guard.child.take() {
            let _ = old.kill().await;
            let _ = old.wait().await;
        }
        guard.node_id = None;

        let conf_path = pw_conf_path()?;
        let conf_text = build_pipewire_conf(&target_sink, &filters);
        std::fs::write(&conf_path, conf_text)
            .map_err(|e| format!("Falha ao gravar configuração PipeWire: {e}"))?;

        let child = Command::new("pipewire")
            .arg("-c")
            .arg(&conf_path)
            .env("LC_ALL", "C")
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|e| format!("Falha ao iniciar PipeWire filter-chain: {e}"))?;

        guard.child = Some(child);
        guard.target_sink = Some(target_sink.clone());
        guard.preamp_db = preamp_db;
        guard.filters = filters;

        // Wait briefly for the virtual sink node to register on PipeWire
        let mut node_id = None;
        for _ in 0..16 {
            tokio::time::sleep(std::time::Duration::from_millis(80)).await;
            if let Some(id) = find_sounddeck_node_id().await {
                node_id = Some(id);
                break;
            }
        }
        guard.node_id = node_id;

        let _ = apply_preamp_volume(preamp_db).await;
        let _ = Command::new("pactl")
            .args(["set-default-sink", "sounddeck_eq"])
            .env("LC_ALL", "C")
            .output()
            .await;

        Ok(WiredEqStatus {
            active: true,
            target_sink: guard.target_sink.clone(),
            preamp_db: guard.preamp_db,
            filter_count: guard.filters.len(),
        })
    }

    pub async fn stop(&self) -> Result<(), String> {
        let mut guard = self.inner.lock().await;
        if let Some(mut child) = guard.child.take() {
            let _ = child.kill().await;
            let _ = child.wait().await;
        }
        guard.node_id = None;
        if let Some(prev) = guard.previous_default_sink.take() {
            let _ = Command::new("pactl")
                .args(["set-default-sink", &prev])
                .env("LC_ALL", "C")
                .output()
                .await;
        } else if let Some(target) = guard.target_sink.as_deref() {
            let _ = Command::new("pactl")
                .args(["set-default-sink", target])
                .env("LC_ALL", "C")
                .output()
                .await;
        }
        Ok(())
    }

    pub fn shutdown_blocking(&self) {
        if let Ok(mut guard) = self.inner.try_lock() {
            if let Some(mut child) = guard.child.take() {
                let _ = child.start_kill();
            }
            if let Some(prev) = guard.previous_default_sink.take() {
                let _ = std::process::Command::new("pactl")
                    .args(["set-default-sink", &prev])
                    .env("LC_ALL", "C")
                    .output();
            }
        }
    }
}

fn pw_conf_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "Diretório de configuração do usuário não encontrado".to_string())?
        .join("sounddeck");
    std::fs::create_dir_all(&base)
        .map_err(|e| format!("Falha ao criar diretório sounddeck: {e}"))?;
    Ok(base.join("pw-wired-eq.conf"))
}

fn pw_label(filter_type: &str) -> &'static str {
    match filter_type {
        "LSC" => "bq_lowshelf",
        "HSC" => "bq_highshelf",
        _ => "bq_peaking",
    }
}

fn build_pipewire_conf(target_sink: &str, filters: &[WiredFilter]) -> String {
    let effective: Vec<WiredFilter> = if filters.is_empty() {
        vec![WiredFilter {
            filter_type: "PK".to_string(),
            fc: 1000.0,
            gain: 0.0,
            q: 1.0,
        }]
    } else {
        filters.to_vec()
    };

    let mut nodes = String::new();
    for (idx, flt) in effective.iter().enumerate() {
        let name = format!("b{}", idx + 1);
        let label = pw_label(&flt.filter_type);
        let fc = flt.fc.clamp(16.0, 20000.0);
        let q = flt.q.clamp(0.1, 16.0);
        let gain = flt.gain.clamp(-18.0, 18.0);
        nodes.push_str(&format!(
            "                    {{ type = builtin name = {name} label = {label} control = {{ \"Freq\" = {fc:.2} \"Q\" = {q:.3} \"Gain\" = {gain:.2} }} }}\n"
        ));
    }

    let mut links = String::new();
    for idx in 0..effective.len().saturating_sub(1) {
        links.push_str(&format!(
            "                    {{ output = \"b{}:Out\" input = \"b{}:In\" }}\n",
            idx + 1,
            idx + 2
        ));
    }

    let escaped_target = target_sink.replace('"', "\\\"");
    format!(
        r#"context.properties = {{ log.level = 0 }}
context.spa-libs = {{
    audio.convert.* = audioconvert/libspa-audioconvert
    support.*       = support/libspa-support
}}
context.modules = [
    {{ name = libpipewire-module-rt flags = [ ifexists nofail ] }}
    {{ name = libpipewire-module-protocol-native }}
    {{ name = libpipewire-module-client-node }}
    {{ name = libpipewire-module-adapter }}
    {{ name = libpipewire-module-filter-chain
        args = {{
            node.description = "Sounddeck EQ"
            media.name       = "Sounddeck EQ"
            filter.graph = {{
                nodes = [
{nodes}                ]
                links = [
{links}                ]
            }}
            audio.channels = 2
            audio.position = [ FL FR ]
            capture.props = {{
                node.name   = "sounddeck_eq"
                media.class = Audio/Sink
            }}
            playback.props = {{
                node.name     = "sounddeck_eq_out"
                node.passive  = true
                target.object = "{escaped_target}"
            }}
        }}
    }}
]
"#
    )
}

async fn find_sounddeck_node_id() -> Option<u32> {
    let out = Command::new("pw-dump")
        .env("LC_ALL", "C")
        .output()
        .await
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let items: serde_json::Value = serde_json::from_slice(&out.stdout).ok()?;
    for item in items.as_array()? {
        let name = item
            .get("info")
            .and_then(|i| i.get("props"))
            .and_then(|p| p.get("node.name"))
            .and_then(|n| n.as_str());
        if name == Some("sounddeck_eq") {
            if let Some(id) = item.get("id").and_then(|v| v.as_u64()) {
                return Some(id as u32);
            }
        }
    }
    None
}

async fn live_update_params(node_id: u32, filters: &[WiredFilter]) -> Result<(), String> {
    let effective: Vec<WiredFilter> = if filters.is_empty() {
        vec![WiredFilter {
            filter_type: "PK".to_string(),
            fc: 1000.0,
            gain: 0.0,
            q: 1.0,
        }]
    } else {
        filters.to_vec()
    };

    let mut pairs = Vec::with_capacity(effective.len() * 3);
    for (idx, flt) in effective.iter().enumerate() {
        let b = format!("b{}", idx + 1);
        pairs.push(format!(
            "\"{b}:Freq\" {:.2} \"{b}:Q\" {:.3} \"{b}:Gain\" {:.2}",
            flt.fc.clamp(16.0, 20000.0),
            flt.q.clamp(0.1, 16.0),
            flt.gain.clamp(-18.0, 18.0),
        ));
    }
    let payload = format!("{{ params = [ {} ] }}", pairs.join(" "));
    let out = Command::new("pw-cli")
        .args(["set-param", &node_id.to_string(), "Props", &payload])
        .env("LC_ALL", "C")
        .output()
        .await
        .map_err(|e| format!("pw-cli falhou: {e}"))?;

    if !out.status.success() {
        return Err("pw-cli set-param retornou erro".to_string());
    }
    Ok(())
}

async fn apply_preamp_volume(preamp_db: f32) -> Result<(), String> {
    let clamped = preamp_db.clamp(-18.0, 0.0);
    let pct = (10.0_f32.powf(clamped / 20.0) * 100.0).round().clamp(10.0, 100.0) as u32;
    let _ = Command::new("pactl")
        .args(["set-sink-volume", "sounddeck_eq", &format!("{pct}%")])
        .env("LC_ALL", "C")
        .output()
        .await;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_valid_pipewire_filter_chain_conf() {
        let conf = build_pipewire_conf(
            "alsa_output.pci-0000_00_1f.3.analog-stereo",
            &[
                WiredFilter {
                    filter_type: "LSC".into(),
                    fc: 105.0,
                    gain: -3.2,
                    q: 0.707,
                },
                WiredFilter {
                    filter_type: "PK".into(),
                    fc: 3200.0,
                    gain: 2.5,
                    q: 1.4,
                },
            ],
        );
        assert!(conf.contains("label = bq_lowshelf"));
        assert!(conf.contains("label = bq_peaking"));
        assert!(conf.contains("output = \"b1:Out\" input = \"b2:In\""));
        assert!(conf.contains("target.object = \"alsa_output.pci-0000_00_1f.3.analog-stereo\""));
    }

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
