use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomEqProfile {
    pub id: String,
    pub name: String,
    pub bands_db: [f32; 8],
    pub created_at: u64,
}

#[derive(Debug, Default, Serialize, Deserialize)]
struct CustomEqStore {
    profiles: Vec<CustomEqProfile>,
}

fn store_path() -> Result<PathBuf, String> {
    let base = dirs::config_dir()
        .ok_or_else(|| "Diretório de configuração do usuário indisponível.".to_string())?;
    Ok(base.join("sounddeck").join("custom_eq.json"))
}

fn load_store() -> Result<CustomEqStore, String> {
    let path = store_path()?;
    if !path.exists() {
        return Ok(CustomEqStore::default());
    }
    let data = std::fs::read_to_string(&path)
        .map_err(|e| format!("Erro ao ler {}: {e}", path.display()))?;
    serde_json::from_str(&data).map_err(|e| format!("JSON inválido em {}: {e}", path.display()))
}

fn write_store(store: &CustomEqStore) -> Result<(), String> {
    let path = store_path()?;
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)
            .map_err(|e| format!("Erro ao criar diretório {}: {e}", parent.display()))?;
    }
    let json = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Erro ao serializar perfis EQ: {e}"))?;
    std::fs::write(&path, json).map_err(|e| format!("Erro ao gravar {}: {e}", path.display()))
}

pub fn list_custom_eqs() -> Result<Vec<CustomEqProfile>, String> {
    Ok(load_store()?.profiles)
}

pub fn save_custom_eq(name: String, bands_db: [f32; 8]) -> Result<CustomEqProfile, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("Nome do perfil de equalizador não pode ser vazio.".to_string());
    }

    let mut store = load_store()?;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let sanitized: [f32; 8] =
        std::array::from_fn(|i| (bands_db[i].clamp(-6.0, 6.0) * 10.0).round() / 10.0);

    if let Some(existing) = store
        .profiles
        .iter_mut()
        .find(|p| p.name.eq_ignore_ascii_case(trimmed))
    {
        existing.name = trimmed.to_string();
        existing.bands_db = sanitized;
        let updated = existing.clone();
        write_store(&store)?;
        return Ok(updated);
    }

    let profile = CustomEqProfile {
        id: format!("eq-{now}-{}", store.profiles.len() + 1),
        name: trimmed.to_string(),
        bands_db: sanitized,
        created_at: now,
    };
    store.profiles.push(profile.clone());
    write_store(&store)?;
    Ok(profile)
}

pub fn delete_custom_eq(id: &str) -> Result<Vec<CustomEqProfile>, String> {
    let mut store = load_store()?;
    store.profiles.retain(|p| p.id != id);
    write_store(&store)?;
    Ok(store.profiles)
}
