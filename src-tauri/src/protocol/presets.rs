use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
pub struct EqPreset {
    pub id: u16,
    pub name: &'static str,
    pub bands_db: [f32; 8],
}

#[allow(dead_code)]
pub const BAND_FREQUENCIES_HZ: [u32; 8] = [100, 200, 400, 800, 1600, 3200, 6400, 12800];

/// Official 22 presets extracted verbatim from `A3947CmdService.<clinit>` / `A3951CmdConstants.<clinit>`.
pub const OFFICIAL_PRESETS: [EqPreset; 22] = [
    EqPreset { id: 0,  name: "Soundcore Signature", bands_db: [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
    EqPreset { id: 1,  name: "Acoustic",            bands_db: [4.0, 1.0, 2.0, 2.0, 4.0, 4.0, 4.0, 2.0] },
    EqPreset { id: 2,  name: "Bass Booster",        bands_db: [4.0, 3.0, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
    EqPreset { id: 3,  name: "Bass Reducer",        bands_db: [-4.0, -3.0, -1.0, 0.0, 0.0, 0.0, 0.0, 0.0] },
    EqPreset { id: 4,  name: "Classical",           bands_db: [3.0, 3.0, -2.0, -2.0, 0.0, 2.0, 3.0, 4.0] },
    EqPreset { id: 5,  name: "Podcast",             bands_db: [-3.0, 2.0, 4.0, 4.0, 3.0, 2.0, 0.0, -2.0] },
    EqPreset { id: 6,  name: "Dance",               bands_db: [2.0, -3.0, -1.0, 1.0, 2.0, 2.0, 1.0, -3.0] },
    EqPreset { id: 7,  name: "Deep",                bands_db: [2.0, 1.0, 3.0, 3.0, 2.0, -2.0, -4.0, -5.0] },
    EqPreset { id: 8,  name: "Electronic",          bands_db: [3.0, 2.0, -2.0, 2.0, 1.0, 2.0, 3.0, 3.0] },
    EqPreset { id: 9,  name: "Flat",                bands_db: [-2.0, -2.0, -1.0, 0.0, 0.0, 0.0, -2.0, -2.0] },
    EqPreset { id: 10, name: "Hip-Hop",             bands_db: [2.0, 3.0, -1.0, -1.0, 2.0, -1.0, 2.0, 3.0] },
    EqPreset { id: 11, name: "Jazz",                bands_db: [2.0, 2.0, -2.0, -2.0, 0.0, 2.0, 3.0, 4.0] },
    EqPreset { id: 12, name: "Latin",               bands_db: [0.0, 0.0, -2.0, -2.0, -2.0, 0.0, 3.0, 5.0] },
    EqPreset { id: 13, name: "Lounge",              bands_db: [-1.0, 2.0, 4.0, 3.0, 0.0, -2.0, 2.0, 1.0] },
    EqPreset { id: 14, name: "Piano",               bands_db: [0.0, 3.0, 3.0, 2.0, 4.0, 5.0, 3.0, 4.0] },
    EqPreset { id: 15, name: "Pop",                 bands_db: [-1.0, 1.0, 3.0, 3.0, 1.0, -1.0, -2.0, -3.0] },
    EqPreset { id: 16, name: "R&B",                 bands_db: [6.0, 2.0, -2.0, -2.0, 2.0, 3.0, 3.0, 4.0] },
    EqPreset { id: 17, name: "Rock",                bands_db: [3.0, 2.0, -1.0, -1.0, 1.0, 3.0, 3.0, 3.0] },
    EqPreset { id: 18, name: "Small Speakers",      bands_db: [4.0, 3.0, 1.0, 0.0, -2.0, -3.0, -4.0, -4.0] },
    EqPreset { id: 19, name: "Spoken Word",         bands_db: [-3.0, -2.0, 1.0, 2.0, 2.0, 1.0, 0.0, -3.0] },
    EqPreset { id: 20, name: "Treble Booster",      bands_db: [-2.0, -2.0, -2.0, -1.0, 1.0, 2.0, 2.0, 4.0] },
    EqPreset { id: 21, name: "Treble Reducer",      bands_db: [0.0, 0.0, 0.0, -2.0, -3.0, -4.0, -4.0, -6.0] },
];

pub fn all_presets() -> Vec<EqPreset> {
    OFFICIAL_PRESETS.to_vec()
}
